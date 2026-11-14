import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import useLayout from './useLayout';
import { resolveCoordinatorHostPort } from '../utils/cookieUtils';
import { connectEventsService, subscribeFilesystemEvents } from '../services/eventsService';
import {
  normalizeDriveId,
  isMatchingDriveEvent,
  sanitizeFolderPath,
  buildFolderRequestKey,
  loadFolderContents,
} from '../services/folderService';

// Custom Hook quản lý nội dung thư mục (folders, pictures, videos) từ Coordinator
// Tuyệt đối không lưu trữ bất kỳ Cache hay biến bộ nhớ dùng chung nào (No Cache)

/**
 * Cập nhật dữ liệu thành công cho store
 * Tuân thủ Quy tắc 16
 */
function applyFolderContentsSuccess({ requestKey, activeKeyRef, data, setStore }) {
  if (activeKeyRef.current === requestKey) {
    setStore({
      key: requestKey,
      data,
      isLoading: false,
      error: null,
    });
  }
}

/**
 * Cập nhật trạng thái lỗi cho store và thông báo toast
 * Tuân thủ Quy tắc 16
 */
function applyFolderContentsFailure({
  requestKey,
  activeKeyRef,
  errMsg,
  isBackground,
  setStore,
  triggerNotification,
}) {
  if (!isBackground && activeKeyRef.current === requestKey) {
    setStore({
      key: requestKey,
      data: null,
      isLoading: false,
      error: errMsg,
    });
    triggerNotification?.({
      type: 'error',
      title: 'Folder Content Error',
      message: errMsg,
    });
  }
}

/**
 * Custom Hook quản lý nội dung thư mục (folders, pictures, videos) từ Coordinator
 * Tuân thủ Quy tắc 8, 9, 10, 16 của frontend/web/AGENTS.md
 * @param {string} driveId - ID ổ đĩa (HDD, SSD, ...)
 * @param {string} currentPath - Đường dẫn tương đối của thư mục
 * @returns {{
 *   data: object,
 *   folders: Array,
 *   pictures: Array,
 *   videos: Array,
 *   isLoading: boolean,
 *   error: string|null,
 *   refreshContents: () => Promise<void>
 * }}
 */
export default function useFolderContents(driveId = 'SSD', currentPath = '') {
  const {
    serverConfig,
    hasServerConnection,
    triggerNotification,
    isSyncLoading,
    syncActiveDrive,
    reportTaskDone,
  } = useLayout();

  // Chuẩn hóa tên/ID ổ cứng và đường dẫn thư mục qua folderService
  const normalizedDriveId = useMemo(() => {
    return normalizeDriveId(driveId) || 'SSD';
  }, [driveId]);

  const cleanPath = useMemo(() => {
    return sanitizeFolderPath(currentPath);
  }, [currentPath]);

  const activeKey = useMemo(() => {
    return buildFolderRequestKey(normalizedDriveId, cleanPath);
  }, [normalizedDriveId, cleanPath]);

  const activeKeyRef = useRef(activeKey);

  useEffect(() => {
    activeKeyRef.current = activeKey;
  }, [activeKey]);

  // Quản lý state gắn chặt theo activeKey duy nhất: tuyệt đối không lưu cache của bất kỳ thư mục cũ nào
  const [store, setStore] = useState({
    key: activeKey,
    data: null,
    isLoading: true,
    error: null,
  });

  const [prevKey, setPrevKey] = useState(activeKey);

  // Tính toán store có hiệu lực ngay tức thì (Zero-delay) trong cùng render phase
  // Xóa trắng ngay lập tức toàn bộ nội dung của thư mục cũ khi đổi đường dẫn / ổ đĩa
  const effectiveStore = useMemo(() => {
    return activeKey !== prevKey
      ? {
          key: activeKey,
          data: null,
          isLoading: true,
          error: null,
        }
      : store;
  }, [activeKey, prevKey, store]);

  // Tự động đồng bộ state ngay trong render phase khi đổi ổ đĩa hoặc đổi thư mục (chuẩn React)
  // Xóa sạch nội dung thư mục cũ khỏi bộ nhớ ngay lập tức
  if (activeKey !== prevKey) {
    setPrevKey(activeKey);
    setStore({
      key: activeKey,
      data: null,
      isLoading: true,
      error: null,
    });
  }

  // Hàm tải dữ liệu nội dung thư mục với try...catch...finally đầy đủ (Quy tắc 8 & 16)
  const fetchContents = useCallback(
    async (targetDrive, targetPath, isBackground = false) => {
      if (!hasServerConnection) return;
      const { host, port } = resolveCoordinatorHostPort(serverConfig);
      if (!host || !port) return;

      const requestKey = buildFolderRequestKey(targetDrive, targetPath);
      if (!isBackground) {
        setStore((prev) =>
          prev.key === requestKey
            ? { ...prev, isLoading: true, error: null }
            : { key: requestKey, data: null, isLoading: true, error: null }
        );
      }

      const minDelayMs = isBackground ? 0 : 200;

      try {
        const res = await loadFolderContents(host, port, {
          drive: targetDrive,
          path: targetPath,
          minDelayMs,
        });

        if (res.ok && res.data) {
          applyFolderContentsSuccess({
            requestKey,
            activeKeyRef,
            data: res.data,
            setStore,
          });
        } else {
          applyFolderContentsFailure({
            requestKey,
            activeKeyRef,
            errMsg: res.error,
            isBackground,
            setStore,
            triggerNotification,
          });
        }
      } finally {
        if (!isBackground) {
          reportTaskDone?.(targetDrive, 'contents');
        }
      }
    },
    [hasServerConnection, serverConfig, triggerNotification, reportTaskDone]
  );

  // Luôn luôn gọi API tải nội dung thư mục mới nhất khi đổi ổ đĩa hoặc thư mục
  useEffect(() => {
    if (!hasServerConnection) return;
    if (effectiveStore.key === activeKey && effectiveStore.data !== null) return;

    let isMounted = true;
    Promise.resolve().then(() => {
      if (isMounted) {
        fetchContents(normalizedDriveId, cleanPath);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [hasServerConnection, activeKey, effectiveStore.key, effectiveStore.data, normalizedDriveId, cleanPath, fetchContents]);

  // Lắng nghe sự kiện WebSocket realtime từ Coordinator qua eventsService (/ws/events)
  useEffect(() => {
    if (!hasServerConnection) return;
    const { host, port } = resolveCoordinatorHostPort(serverConfig);
    if (!host || !port) return;

    connectEventsService(host, port);

    const unsubscribe = subscribeFilesystemEvents((event) => {
      if (isMatchingDriveEvent(event?.drive, normalizedDriveId)) {
        fetchContents(normalizedDriveId, cleanPath, true);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [hasServerConnection, serverConfig, normalizedDriveId, cleanPath, fetchContents]);

  // Lắng nghe sự kiện nội bộ folder-deleted / items-deleted / folder-renamed / refresh-contents để cập nhật nội dung tức thì
  useEffect(() => {
    const handleRefresh = () => {
      fetchContents(normalizedDriveId, cleanPath, true);
    };
    window.addEventListener('folder-deleted', handleRefresh);
    window.addEventListener('items-deleted', handleRefresh);
    window.addEventListener('folder-renamed', handleRefresh);
    window.addEventListener('refresh-contents', handleRefresh);
    return () => {
      window.removeEventListener('folder-deleted', handleRefresh);
      window.removeEventListener('items-deleted', handleRefresh);
      window.removeEventListener('folder-renamed', handleRefresh);
      window.removeEventListener('refresh-contents', handleRefresh);
    };
  }, [fetchContents, normalizedDriveId, cleanPath]);

  // KHÓA DỮ LIỆU THEO EFFECTIVE STORE
  const isKeyMatched = effectiveStore.key === activeKey;
  const currentData = isKeyMatched ? effectiveStore.data : null;
  const isSyncing = isSyncLoading && syncActiveDrive === normalizedDriveId;
  const isLoading = isSyncing || (isKeyMatched ? effectiveStore.isLoading : true);
  const error = isKeyMatched ? effectiveStore.error : null;

  return {
    data: currentData,
    folders: currentData?.folders || [],
    pictures: currentData?.pictures || [],
    videos: currentData?.videos || [],
    isLoading,
    isSyncing,
    isRefreshing: isLoading && Boolean(currentData),
    error,
    refreshContents: () => fetchContents(normalizedDriveId, cleanPath),
  };
}
