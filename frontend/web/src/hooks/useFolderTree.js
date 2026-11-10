import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import useLayout from './useLayout';
import { getFolderTreeApi } from '../api/apiCoordinator';
import { resolveCoordinatorHostPort } from '../utils/cookieUtils';

// Custom Hook quản lý trạng thái, tải dữ liệu và đồng bộ Realtime cho Cây thư mục (Folder Tree)
// Tuyệt đối không lưu trữ bất kỳ Cache hay biến bộ nhớ dùng chung nào (No Cache)

/**
 * Chuẩn hóa định danh ổ đĩa
 */
function normalizeDriveId(drive) {
  if (!drive) return '';
  const s = String(drive).trim().toUpperCase();
  if (s === 'DRIVE-1') return 'HDD';
  if (s === 'DRIVE-2') return 'SSD';
  return s;
}

/**
 * Kiểm tra xem sự kiện hệ thống tệp có khớp với ổ đĩa đang hoạt động hay không
 */
function isMatchingDriveEvent(eventDriveRaw, currentDriveRaw) {
  const eventDrive = normalizeDriveId(eventDriveRaw);
  const currentDrive = normalizeDriveId(currentDriveRaw);
  return !eventDrive || eventDrive === currentDrive;
}

/**
 * Điều phối phát sự kiện tiến trình sao chép ngầm toàn cục
 * Tuân thủ Quy tắc 16 (Small Single-Purpose Dispatcher)
 */
function dispatchBatchProgressEvent(message) {
  const job = message?.batchJob || message?.batch_job_progress;
  if (!job) return;

  window.dispatchEvent(
    new CustomEvent('folder-copying-progress', {
      detail: {
        id: job.id,
        name: job.target_name || job.source_name,
        targetName: job.target_name,
        sourceName: job.source_name,
        itemType: job.item_type || 'folder',
        destDrive: job.dest_drive,
        destPath: job.dest_folder,
        progress: typeof job.percent === 'number' ? job.percent : 0,
        status: job.status,
        totalBytes: job.total_bytes,
        copiedBytes: job.copied_bytes,
      },
    })
  );
}

/**
 * Phân tích và điều phối tin nhắn Realtime WebSocket
 * Tuân thủ Quy tắc 16
 */
function handleRealtimeEventMessage(eventData, currentDrive, onFsEvent) {
  try {
    const message = JSON.parse(eventData);
    if (message?.type === 'filesystem_event') {
      if (isMatchingDriveEvent(message?.event?.drive, currentDrive)) {
        onFsEvent?.();
      }
    } else if (message?.type === 'batch_job_progress') {
      dispatchBatchProgressEvent(message);
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
}

/**
 * Cập nhật dữ liệu thành công cho tree state
 * Tuân thủ Quy tắc 16
 */
function applyFolderTreeSuccess({ driveToFetch, activeTreeDriveRef, data, setTreeState }) {
  if (activeTreeDriveRef.current === driveToFetch) {
    setTreeState({
      driveId: driveToFetch,
      folders: data,
      isLoading: false,
    });
  }
}

/**
 * Cập nhật trạng thái lỗi cho tree state và thông báo toast
 * Tuân thủ Quy tắc 16
 */
function applyFolderTreeFailure({
  driveToFetch,
  activeTreeDriveRef,
  errMsg,
  isBackground,
  setTreeState,
  triggerNotification,
}) {
  if (!isBackground && activeTreeDriveRef.current === driveToFetch) {
    setTreeState({
      driveId: driveToFetch,
      folders: [],
      isLoading: false,
    });
    triggerNotification?.({
      type: 'error',
      title: 'Folder Error',
      message: errMsg,
    });
  }
}

/**
 * Custom Hook quản lý trạng thái, tải dữ liệu và đồng bộ Realtime cho Cây thư mục (Folder Tree)
 * Tuân thủ quy tắc 8, 9, 10, 16 của frontend/web/AGENTS.md
 * @param {string} activeDriveId - ID ổ đĩa hiện tại (HDD, SSD, ...)
 * @returns {{
 *   folders: Array,
 *   normalizedDriveId: string,
 *   isFetchingTree: boolean,
 *   refreshFolderTree: () => Promise<void>
 * }}
 */
export default function useFolderTree(activeDriveId = 'HDD') {
  const {
    serverConfig,
    hasServerConnection,
    triggerNotification,
    isSyncLoading,
    syncActiveDrive,
    reportTaskDone,
  } = useLayout();
  const wsRef = useRef(null);

  // Chuẩn hóa tên/ID ổ cứng: hỗ trợ cả HDD/SSD và legacy drive-1/drive-2
  const normalizedDriveId = useMemo(() => {
    if (activeDriveId === 'drive-1') return 'HDD';
    if (activeDriveId === 'drive-2') return 'SSD';
    return activeDriveId || 'HDD';
  }, [activeDriveId]);

  const [prevDriveId, setPrevDriveId] = useState(normalizedDriveId);
  const activeTreeDriveRef = useRef(normalizedDriveId);

  useEffect(() => {
    activeTreeDriveRef.current = normalizedDriveId;
  }, [normalizedDriveId]);

  // Quản lý state gắn chặt theo driveId duy nhất: tuyệt đối không lưu cache của bất kỳ ổ đĩa cũ nào
  const [treeState, setTreeState] = useState({
    driveId: normalizedDriveId,
    folders: [],
    isLoading: true,
  });

  // Tính toán store có hiệu lực ngay tức thì (Zero-delay) trong cùng render phase
  // Xóa trắng ngay lập tức toàn bộ thư mục của ổ cũ khi đổi ổ đĩa
  const effectiveTreeState = useMemo(() => {
    return normalizedDriveId !== prevDriveId
      ? {
          driveId: normalizedDriveId,
          folders: [],
          isLoading: true,
        }
      : treeState;
  }, [normalizedDriveId, prevDriveId, treeState]);

  // Tự động đồng bộ state ngay trong render phase khi đổi ổ đĩa (chuẩn React)
  // Xóa sạch thư mục của ổ cũ khỏi bộ nhớ ngay lập tức
  if (normalizedDriveId !== prevDriveId) {
    setPrevDriveId(normalizedDriveId);
    setTreeState({
      driveId: normalizedDriveId,
      folders: [],
      isLoading: true,
    });
  }

  // Hàm tải dữ liệu cây thư mục từ API với cấu trúc try...catch...finally đầy đủ (Quy tắc 8 & 16)
  const fetchTree = useCallback(
    async (driveToFetch, isBackground = false) => {
      if (!hasServerConnection) return;
      const { host, port } = resolveCoordinatorHostPort(serverConfig);
      if (!host || !port) return;

      if (!isBackground) {
        setTreeState((prev) =>
          prev.driveId === driveToFetch
            ? { ...prev, isLoading: true }
            : { driveId: driveToFetch, folders: [], isLoading: true }
        );
      }

      try {
        const res = await getFolderTreeApi(host, port, driveToFetch);
        if (res.ok && Array.isArray(res.data)) {
          applyFolderTreeSuccess({
            driveToFetch,
            activeTreeDriveRef,
            data: res.data,
            setTreeState,
          });
        } else if (!res.ok) {
          const errMsg = res.error || `Cannot retrieve folder structure for ${driveToFetch}.`;
          applyFolderTreeFailure({
            driveToFetch,
            activeTreeDriveRef,
            errMsg,
            isBackground,
            setTreeState,
            triggerNotification,
          });
        }
      } catch (err) {
        const errMsg = err.message || `An error occurred while loading folder tree for ${driveToFetch}.`;
        applyFolderTreeFailure({
          driveToFetch,
          activeTreeDriveRef,
          errMsg,
          isBackground,
          setTreeState,
          triggerNotification,
        });
      } finally {
        if (!isBackground) {
          reportTaskDone?.(driveToFetch, 'tree');
        }
      }
    },
    [hasServerConnection, serverConfig, triggerNotification, reportTaskDone]
  );

  // Luôn luôn gọi API tải cây thư mục mới khi đổi ổ đĩa hoặc khi chưa có dữ liệu của ổ này
  useEffect(() => {
    if (!hasServerConnection) return;
    if (effectiveTreeState.driveId === normalizedDriveId && effectiveTreeState.folders.length > 0) return;

    let isMounted = true;
    Promise.resolve().then(() => {
      if (isMounted) {
        fetchTree(normalizedDriveId);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [hasServerConnection, normalizedDriveId, effectiveTreeState.driveId, effectiveTreeState.folders.length, fetchTree]);

  // Lắng nghe sự kiện WebSocket realtime từ Coordinator (/ws/events)
  useEffect(() => {
    if (!hasServerConnection) return;
    let isMounted = true;
    let reconnectTimer = null;
    const { host, port } = resolveCoordinatorHostPort(serverConfig);
    if (!host || !port) return;

    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProtocol}//${host}:${port}/ws/events`;

    const connectWebSocket = () => {
      if (!isMounted) return;

      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onmessage = (event) => {
          if (!isMounted) return;
          handleRealtimeEventMessage(event.data, normalizedDriveId, () => {
            fetchTree(normalizedDriveId, true);
          });
        };

        ws.onclose = () => {
          if (!isMounted) return;
          // Tự động kết nối lại sau 2 giây nếu server khởi động lại hoặc ngắt kết nối
          reconnectTimer = setTimeout(connectWebSocket, 2000);
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        if (isMounted) {
          reconnectTimer = setTimeout(connectWebSocket, 2000);
        }
      }
    };

    connectWebSocket();

    return () => {
      isMounted = false;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [hasServerConnection, serverConfig, normalizedDriveId, fetchTree]);

  // Lắng nghe sự kiện nội bộ refresh-tree / folder-deleted để cập nhật cây ngay lập tức
  useEffect(() => {
    const handleRefresh = () => {
      fetchTree(normalizedDriveId, true);
    };
    window.addEventListener('refresh-tree', handleRefresh);
    window.addEventListener('folder-deleted', handleRefresh);
    return () => {
      window.removeEventListener('refresh-tree', handleRefresh);
      window.removeEventListener('folder-deleted', handleRefresh);
    };
  }, [fetchTree, normalizedDriveId]);

  const refreshFolderTree = useCallback(() => {
    return fetchTree(normalizedDriveId);
  }, [fetchTree, normalizedDriveId]);

  // KHÓA CHẶT: Chỉ trả về folders khi driveId của store khớp 100% với normalizedDriveId hiện tại
  // Nếu đang ở HDD mà store là SSD: lập tức trả về [] rỗng, loại bỏ sạch dữ liệu cũ
  const isDriveMatched = effectiveTreeState.driveId === normalizedDriveId;
  const effectiveFolders = isDriveMatched ? effectiveTreeState.folders : [];
  const isSyncing = isSyncLoading && syncActiveDrive === normalizedDriveId;
  const isFetchingTree = isSyncing || !isDriveMatched || effectiveTreeState.isLoading;

  return {
    folders: effectiveFolders,
    normalizedDriveId,
    isFetchingTree,
    refreshFolderTree,
  };
}
