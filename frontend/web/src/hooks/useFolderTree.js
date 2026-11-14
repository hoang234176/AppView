import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import useLayout from './useLayout';
import { resolveCoordinatorHostPort } from '../utils/cookieUtils';
import { connectEventsService, subscribeFilesystemEvents } from '../services/eventsService';
import {
  normalizeDriveId,
  isMatchingDriveEvent,
  loadFolderTree,
} from '../services/folderService';

// Custom Hook quản lý trạng thái, tải dữ liệu và đồng bộ Realtime cho Cây thư mục (Folder Tree)
// Tuyệt đối không lưu trữ bất kỳ Cache hay biến bộ nhớ dùng chung nào (No Cache)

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

  // Chuẩn hóa tên/ID ổ cứng qua folderService
  const normalizedDriveId = useMemo(() => {
    return normalizeDriveId(activeDriveId) || 'HDD';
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
        const res = await loadFolderTree(host, port, driveToFetch);
        if (res.ok) {
          applyFolderTreeSuccess({
            driveToFetch,
            activeTreeDriveRef,
            data: res.folders,
            setTreeState,
          });
        } else {
          applyFolderTreeFailure({
            driveToFetch,
            activeTreeDriveRef,
            errMsg: res.error,
            isBackground,
            setTreeState,
            triggerNotification,
          });
        }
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

  // Lắng nghe sự kiện WebSocket realtime từ Coordinator qua eventsService (/ws/events)
  useEffect(() => {
    if (!hasServerConnection) return;
    const { host, port } = resolveCoordinatorHostPort(serverConfig);
    if (!host || !port) return;

    connectEventsService(host, port);

    const unsubscribe = subscribeFilesystemEvents((event) => {
      if (isMatchingDriveEvent(event?.drive, normalizedDriveId)) {
        fetchTree(normalizedDriveId, true);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [hasServerConnection, serverConfig, normalizedDriveId, fetchTree]);

  // Lắng nghe sự kiện nội bộ refresh-tree / folder-deleted / items-deleted / folder-renamed để cập nhật cây ngay lập tức
  useEffect(() => {
    const handleRefresh = () => {
      fetchTree(normalizedDriveId, true);
    };
    window.addEventListener('refresh-tree', handleRefresh);
    window.addEventListener('folder-deleted', handleRefresh);
    window.addEventListener('items-deleted', handleRefresh);
    window.addEventListener('folder-renamed', handleRefresh);
    return () => {
      window.removeEventListener('refresh-tree', handleRefresh);
      window.removeEventListener('folder-deleted', handleRefresh);
      window.removeEventListener('items-deleted', handleRefresh);
      window.removeEventListener('folder-renamed', handleRefresh);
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
