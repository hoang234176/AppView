/* eslint-disable react-refresh/only-export-components */
import { createContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { checkCoordinatorHealth } from '../api/api';

export const LayoutContext = createContext(null);

export function LayoutProvider({ children }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 768;
    }
    return false;
  });

  const [sidebarWidth, setSidebarWidth] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('appview_sidebar_width');
      if (saved) {
        const val = parseFloat(saved);
        if (!isNaN(val) && val >= 15 && val <= 40) {
          return val;
        }
      }
    }
    return 25;
  });

  const sidebarWidthRef = useRef(sidebarWidth);

  useEffect(() => {
    sidebarWidthRef.current = sidebarWidth;
    document.documentElement.style.setProperty('--sidebar-width', `${sidebarWidth}%`);
  }, [sidebarWidth]);

  const [isResizing, setIsResizing] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [activeView, setActiveView] = useState('contents');
  const [isContentLoading, setIsContentLoading] = useState(false);
  const [isHeaderRightVisible, setIsHeaderRightVisible] = useState(true);
  const [isHeaderRightExiting, setIsHeaderRightExiting] = useState(false);
  const [isHeaderTitleVisible, setIsHeaderTitleVisible] = useState(false);
  const [isSettingsClosing, setIsSettingsClosing] = useState(false);
  const [hasServerConnection, setHasServerConnection] = useState(false);
  const [isInitialCheckDone, setIsInitialCheckDone] = useState(false);
  const [initialConnectionError, setInitialConnectionError] = useState('');
  const [initialServerValues, setInitialServerValues] = useState({ host: '', port: '' });
  const [serverConfig, setServerConfig] = useState({
    coordinator: { host: '', port: '' },
    download: { host: '', port: '' },
    storage: { host: '', port: '' },
  });
  const [notifications, setNotifications] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isNewFolderOpen, setIsNewFolderOpen] = useState(false);
  const [isRenameFolderOpen, setIsRenameFolderOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState(null);
  const [isGetInfoOpen, setIsGetInfoOpen] = useState(false);
  const [getInfoTarget, setGetInfoTarget] = useState(null);
  const [isDeleteFolderOpen, setIsDeleteFolderOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isNewDownloadOpen, setIsNewDownloadOpen] = useState(false);
  const [sortBy, setSortBy] = useState('kind');
  const [copiedItem, setCopiedItem] = useState(null);
  const [copiedItems, setCopiedItems] = useState([]);
  const copiedItemRef = useRef(null);
  useEffect(() => {
    copiedItemRef.current = copiedItem;
  }, [copiedItem]);
  const [activeCopyingJobs, setActiveCopyingJobs] = useState([]);

  const openNewFolder = useCallback(() => {
    setIsNewFolderOpen(true);
  }, []);

  const closeNewFolder = useCallback(() => {
    setIsNewFolderOpen(false);
  }, []);

  const openRenameFolder = useCallback((target) => {
    setRenameTarget(target || null);
    setIsRenameFolderOpen(true);
  }, []);

  const closeRenameFolder = useCallback(() => {
    setIsRenameFolderOpen(false);
    setRenameTarget(null);
  }, []);

  const openGetInfo = useCallback((target = null) => {
    setGetInfoTarget(target || null);
    setIsGetInfoOpen(true);
  }, []);

  const closeGetInfo = useCallback(() => {
    setIsGetInfoOpen(false);
    setGetInfoTarget(null);
  }, []);

  const openDeleteFolder = useCallback((target = null) => {
    setDeleteTarget(target || null);
    setIsDeleteFolderOpen(true);
  }, []);

  const closeDeleteFolder = useCallback(() => {
    setIsDeleteFolderOpen(false);
    setDeleteTarget(null);
  }, []);

  const openNewDownload = useCallback(() => {
    setIsNewDownloadOpen(true);
  }, []);

  const closeNewDownload = useCallback(() => {
    setIsNewDownloadOpen(false);
  }, []);

  const clearSearchQuery = useCallback(() => {
    setSearchQuery('');
  }, []);

  // Barrier đồng bộ loading giữa SidebarTree và Main-Content (tối thiểu 400ms, cùng tắt ở đúng 1 frame)
  const [syncState, setSyncState] = useState({
    activeDrive: '',
    isSyncLoading: false,
  });

  const barrierDriveRef = useRef('');
  const barrierTimerRef = useRef(null);
  const fallbackTimerRef = useRef(null);
  const taskStatusRef = useRef({ treeDone: true, contentsDone: true, startTime: 0 });

  const clearSyncBarrier = useCallback(() => {
    if (barrierTimerRef.current) {
      clearTimeout(barrierTimerRef.current);
      barrierTimerRef.current = null;
    }
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    setSyncState((prev) => ({
      ...prev,
      isSyncLoading: false,
    }));
  }, []);

  const startSyncBarrier = useCallback((driveId) => {
    if (!driveId) return;
    const normalizedDrive = driveId === 'drive-1' ? 'HDD' : driveId === 'drive-2' ? 'SSD' : driveId;
    if (barrierTimerRef.current) {
      clearTimeout(barrierTimerRef.current);
      barrierTimerRef.current = null;
    }
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    const now = Date.now();
    barrierDriveRef.current = normalizedDrive;
    taskStatusRef.current = { treeDone: false, contentsDone: false, startTime: now };
    setSyncState({
      activeDrive: normalizedDrive,
      isSyncLoading: true,
    });

    // Safety fallback: giải phóng barrier sau tối đa 3 giây nếu một tác vụ bị hủy hoặc không mount
    fallbackTimerRef.current = setTimeout(() => {
      setSyncState((prev) => ({
        ...prev,
        isSyncLoading: false,
      }));
      fallbackTimerRef.current = null;
    }, 3000);
  }, []);

  const reportTaskDone = useCallback((driveId, taskType) => {
    const normalizedDrive = driveId === 'drive-1' ? 'HDD' : driveId === 'drive-2' ? 'SSD' : driveId;
    if (!normalizedDrive || barrierDriveRef.current !== normalizedDrive) return;

    if (taskType === 'tree') {
      taskStatusRef.current.treeDone = true;
    } else if (taskType === 'contents') {
      taskStatusRef.current.contentsDone = true;
    }

    if (taskStatusRef.current.treeDone && taskStatusRef.current.contentsDone) {
      if (fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
      const elapsed = Date.now() - taskStatusRef.current.startTime;
      const remaining = Math.max(0, 400 - elapsed);

      if (barrierTimerRef.current) {
        clearTimeout(barrierTimerRef.current);
      }

      barrierTimerRef.current = setTimeout(() => {
        setSyncState((prev) => ({
          ...prev,
          isSyncLoading: false,
        }));
        barrierTimerRef.current = null;
      }, remaining);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (barrierTimerRef.current) clearTimeout(barrierTimerRef.current);
      if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
    };
  }, []);

  const dismissNotification = useCallback((id) => {
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isExiting: true } : item))
    );
  }, []);

  const removeNotification = useCallback((id) => {
    setNotifications((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const triggerNotification = useCallback((options = {}) => {
    const newId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    let type = 'success';
    if (options?.type === 'error') {
      type = 'error';
    } else if (options?.type === 'warning') {
      type = 'warning';
    }
    const defaultTitle = type === 'error' ? 'Error' : type === 'warning' ? 'Warning' : 'Success';
    const title = options?.title || defaultTitle;
    const message = typeof options?.message === 'string' ? options.message : '';

    setNotifications((prev) => {
      const active = prev.filter((item) => !item.isExiting);
      const updated = [{ id: newId, type, title, message, isExiting: false }, ...prev];
      // Nếu số lượng thẻ đang hiển thị >= 4, tự động trượt tắt thẻ ở dưới cùng
      if (active.length >= 4) {
        const bottomActive = active[active.length - 1];
        return updated.map((item) =>
          item.id === bottomActive.id ? { ...item, isExiting: true } : item
        );
      }
      return updated;
    });
  }, []);

  const copyItem = useCallback((item) => {
    if (!item) return;
    const cleanItem = {
      name: item.name || '',
      path: item.path || item.srcPath || '',
      type: item.type || 'folder',
      drive: item.drive || item.srcDrive || 'HDD',
      mode: 'copy',
      thumbnail_url: item.thumbnail_url || item.url || '',
      url: item.url || '',
    };
    setCopiedItem(cleanItem);
    setCopiedItems([cleanItem]);
    triggerNotification({
      type: 'success',
      title: 'Item Copied',
      message: `Ready to paste: "${cleanItem.name}"`,
    });
  }, [triggerNotification]);

  const copyItems = useCallback((items) => {
    if (!Array.isArray(items) || items.length === 0) return;
    const cleanItems = items.map((it) => ({
      name: it.name || '',
      path: it.path || it.srcPath || '',
      type: it.type || 'folder',
      drive: it.drive || it.srcDrive || 'HDD',
      mode: 'copy',
      thumbnail_url: it.thumbnail_url || it.url || '',
      url: it.url || '',
    }));
    setCopiedItem(cleanItems[0]);
    setCopiedItems(cleanItems);
    triggerNotification({
      type: 'success',
      title: cleanItems.length > 1 ? `${cleanItems.length} Items Copied` : 'Item Copied',
      message: cleanItems.length > 1 ? `Ready to paste ${cleanItems.length} items` : `Ready to paste: "${cleanItems[0].name}"`,
    });
  }, [triggerNotification]);

  const copyFolders = copyItems;

  const cutItem = useCallback((item) => {
    if (!item) return;
    const cleanItem = {
      name: item.name || '',
      path: item.path || item.srcPath || '',
      type: item.type || 'folder',
      drive: item.drive || item.srcDrive || 'HDD',
      mode: 'cut',
      thumbnail_url: item.thumbnail_url || item.url || '',
      url: item.url || '',
    };
    setCopiedItem(cleanItem);
    setCopiedItems([cleanItem]);
    triggerNotification({
      type: 'success',
      title: 'Item Cut',
      message: `Ready to move: "${cleanItem.name}"`,
    });
  }, [triggerNotification]);

  const cutItems = useCallback((items) => {
    if (!Array.isArray(items) || items.length === 0) return;
    const cleanItems = items.map((it) => ({
      name: it.name || '',
      path: it.path || it.srcPath || '',
      type: it.type || 'folder',
      drive: it.drive || it.srcDrive || 'HDD',
      mode: 'cut',
      thumbnail_url: it.thumbnail_url || it.url || '',
      url: it.url || '',
    }));
    setCopiedItem(cleanItems[0]);
    setCopiedItems(cleanItems);
    triggerNotification({
      type: 'success',
      title: cleanItems.length > 1 ? `${cleanItems.length} Items Cut` : 'Item Cut',
      message: cleanItems.length > 1 ? `Ready to move ${cleanItems.length} items` : `Ready to move: "${cleanItems[0].name}"`,
    });
  }, [triggerNotification]);

  const clearCopiedItem = useCallback(() => {
    setCopiedItem(null);
    setCopiedItems([]);
  }, []);

  // Lắng nghe và quản lý toàn cục các tác vụ sao chép thư mục/tập tin theo thời gian thực
  useEffect(() => {
    const handleCopyStart = (e) => {
      const { key, name, sourceName, type, destDrive, destPath, isSameFolder } = e.detail || {};
      if (!key || !name) return;
      setActiveCopyingJobs((prev) => {
        if (prev.some((j) => j.key === key)) return prev;
        const cleanDest = String(destPath || '').trim().replace(/^\/+|\/+$/g, '');
        const targetRelPath = cleanDest ? `${cleanDest}/${name}` : name;
        return [
          ...prev,
          {
            key,
            itemKey: key,
            id: key,
            name,
            sourceName: sourceName || name,
            type: type || 'folder',
            destDrive: String(destDrive || 'HDD').trim(),
            destPath: cleanDest,
            path: targetRelPath,
            isSameFolder: Boolean(isSameFolder),
            isCopying: true,
            copyProgress: 0,
          },
        ];
      });
    };

    const handleCopyProgress = (e) => {
      const { id, name, targetName, sourceName, itemType, destDrive, destPath, progress, status, totalBytes, copiedBytes } = e.detail || {};
      const jobId = id || name;
      if (!jobId) return;

      const targetDisplayName = targetName || name || sourceName;
      const cleanDest = String(destPath || '').trim().replace(/^\/+|\/+$/g, '');
      const targetRelPath = cleanDest ? `${cleanDest}/${targetDisplayName}` : targetDisplayName;
      const prog = typeof progress === 'number' ? progress : 0;
      const numTotalBytes = typeof totalBytes === 'number' ? totalBytes : 0;

      if (status === 'completed' || status === 'failed') {
        if (status === 'completed' && numTotalBytes > 0) {
          window.dispatchEvent(
            new CustomEvent('folder-size-cached', {
              detail: {
                drive: String(destDrive || 'HDD').trim(),
                path: targetRelPath,
                size: numTotalBytes,
              },
            })
          );
        }
        setActiveCopyingJobs((prev) => prev.filter((j) => j.id !== jobId && j.key !== jobId));
        if (status === 'completed') {
          window.dispatchEvent(new CustomEvent('refresh-contents'));
          window.dispatchEvent(new CustomEvent('refresh-tree'));
        }
        return;
      }

      const currentCopied = copiedItemRef.current;
      const thumb = (itemType !== 'folder' && currentCopied) ? (currentCopied.thumbnail_url || currentCopied.url || '') : '';
      const mediaUrl = (itemType !== 'folder' && currentCopied) ? (currentCopied.url || '') : '';

      setActiveCopyingJobs((prev) => {
        const index = prev.findIndex((j) => j.id === jobId || j.key === jobId);
        if (index >= 0) {
          const updated = [...prev];
          updated[index] = {
            ...updated[index],
            name: targetDisplayName,
            type: itemType || updated[index].type || 'folder',
            copyProgress: prog,
            totalBytes: numTotalBytes > 0 ? numTotalBytes : updated[index].totalBytes,
            copiedBytes: typeof copiedBytes === 'number' ? copiedBytes : updated[index].copiedBytes,
            thumbnail_url: updated[index].thumbnail_url || thumb,
            url: updated[index].url || mediaUrl,
          };
          return updated;
        }
        return [
          ...prev,
          {
            key: jobId,
            id: jobId,
            name: targetDisplayName,
            sourceName: sourceName || targetDisplayName,
            type: itemType || 'folder',
            destDrive: String(destDrive || 'HDD').trim(),
            destPath: cleanDest,
            path: targetRelPath,
            isCopying: true,
            copyProgress: prog,
            totalBytes: numTotalBytes,
            copiedBytes: typeof copiedBytes === 'number' ? copiedBytes : 0,
            thumbnail_url: thumb,
            url: mediaUrl,
          },
        ];
      });
    };

    const handleCopyEnd = (e) => {
      const { key, id } = e.detail || {};
      const targetId = id || key;
      if (!targetId) return;
      setActiveCopyingJobs((prev) => prev.filter((job) => job.key !== targetId && job.id !== targetId));
    };

    window.addEventListener('folder-copying-start', handleCopyStart);
    window.addEventListener('folder-copying-progress', handleCopyProgress);
    window.addEventListener('folder-copying-end', handleCopyEnd);

    return () => {
      window.removeEventListener('folder-copying-start', handleCopyStart);
      window.removeEventListener('folder-copying-progress', handleCopyProgress);
      window.removeEventListener('folder-copying-end', handleCopyEnd);
    };
  }, []);

  // Kiểm tra kết nối server ngầm khi khởi động App
  useEffect(() => {
    let isMounted = true;

    async function checkSavedServer() {
      let savedHost = '';
      let savedPort = '';

      try {
        const raw = localStorage.getItem('setting');
        if (raw) {
          const parsed = JSON.parse(raw);
          const coordSetting = parsed?.['connect-server']?.coordinator || parsed?.['connect-server'];
          savedHost = coordSetting?.host ? String(coordSetting.host).trim() : '';
          savedPort = coordSetting?.port ? String(coordSetting.port).trim() : '';
        }
      } catch (e) {
        console.error('Failed to parse setting from localStorage', e);
      }

      if (!savedHost || !savedPort) {
        if (isMounted) {
          setHasServerConnection(false);
          setIsInitialCheckDone(true);
        }
        return;
      }

      try {
        const result = await checkCoordinatorHealth(savedHost, savedPort);
        if (isMounted) {
          if (result.ok) {
            setHasServerConnection(true);
            setServerConfig((prev) => ({
              ...prev,
              coordinator: { host: savedHost, port: savedPort },
            }));
          } else {
            const errMsg = result.error || `Failed to connect to server at http://${savedHost}:${savedPort}`;
            setHasServerConnection(false);
            setInitialConnectionError(errMsg);
            setInitialServerValues({ host: savedHost, port: savedPort });
            triggerNotification({
              type: 'error',
              title: 'Connection Failed',
              message: errMsg,
            });
          }
        }
      } catch (err) {
        if (isMounted) {
          const errMsg = err.message || 'Error connecting to saved server.';
          setHasServerConnection(false);
          setInitialConnectionError(errMsg);
          setInitialServerValues({ host: savedHost, port: savedPort });
          triggerNotification({
            type: 'error',
            title: 'Connection Error',
            message: errMsg,
          });
        }
      } finally {
        if (isMounted) {
          setIsInitialCheckDone(true);
        }
      }
    }

    checkSavedServer();

    return () => {
      isMounted = false;
    };
  }, [triggerNotification]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;

    const mediaQuery = window.matchMedia('(max-width: 767px)');

    const handleResize = (e) => {
      const mobile = e.matches;
      setIsMobile(mobile);
      if (!mobile) {
        setIsSidebarOpen(false);
      }
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleResize);
    } else {
      mediaQuery.addListener(handleResize);
    }

    return () => {
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener('change', handleResize);
      } else {
        mediaQuery.removeListener(handleResize);
      }
    };
  }, []);

  const toggleSidebar = useCallback(() => setIsSidebarOpen((prev) => !prev), []);
  const openSidebar = useCallback(() => setIsSidebarOpen(true), []);
  const closeSidebar = useCallback(() => setIsSidebarOpen(false), []);

  const startResizing = useCallback((e) => {
    e.preventDefault();
    setIsResizing(true);
  }, []);

  const resetSidebarWidth = useCallback(() => {
    if (Math.abs(sidebarWidthRef.current - 25) < 0.1) return;

    setIsResetting(true);
    document.documentElement.style.setProperty('--sidebar-width', '25%');
    setSidebarWidth(25);
    if (typeof window !== 'undefined') {
      localStorage.setItem('appview_sidebar_width', '25');
    }

    setTimeout(() => {
      setIsResetting(false);
    }, 350);
  }, []);

  const showContentLoading = useCallback(() => setIsContentLoading(true), []);
  const hideContentLoading = useCallback(() => setIsContentLoading(false), []);

  const showHeaderRight = useCallback(() => {
    setIsHeaderRightExiting(false);
    setIsHeaderRightVisible(true);
  }, []);

  const hideHeaderRight = useCallback(() => {
    setIsHeaderRightExiting(true);
    setTimeout(() => {
      setIsHeaderRightVisible(false);
      setIsHeaderRightExiting(false);
    }, 240);
  }, []);

  const closeSettings = useCallback((onComplete) => {
    setIsSettingsClosing(true);
    setTimeout(() => {
      setIsSettingsClosing(false);
      showHeaderRight();
      if (onComplete) {
        onComplete();
      }
    }, 180);
  }, [showHeaderRight]);

  // 60-120 FPS Hardware-Accelerated Zero-Render Drag Handler
  useEffect(() => {
    if (!isResizing) return;

    let rafId = null;
    let latestPercentage = sidebarWidthRef.current;

    const calculatePercentage = (clientX) => {
      const appLeft = window.innerWidth * 0.01;
      const appWidth = window.innerWidth * 0.98;
      const currentX = clientX - appLeft;
      let percentage = (currentX / appWidth) * 100;

      if (percentage < 15) percentage = 15;
      if (percentage > 40) percentage = 40;

      return percentage;
    };

    const handleMouseMove = (e) => {
      const percentage = calculatePercentage(e.clientX);
      latestPercentage = percentage;

      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        document.documentElement.style.setProperty('--sidebar-width', `${latestPercentage}%`);
        rafId = null;
      });
    };

    const handleMouseUp = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      document.documentElement.style.setProperty('--sidebar-width', `${latestPercentage}%`);
      setSidebarWidth(latestPercentage);
      setIsResizing(false);
      if (typeof window !== 'undefined') {
        localStorage.setItem('appview_sidebar_width', latestPercentage.toFixed(2));
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseup', handleMouseUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    return () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
      }
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isResizing]);

  const contextValue = useMemo(() => ({
    isSidebarOpen,
    isMobile,
    toggleSidebar,
    openSidebar,
    closeSidebar,
    sidebarWidth,
    isResizing,
    isResetting,
    startResizing,
    resetSidebarWidth,
    activeView,
    setActiveView,
    isContentLoading,
    showContentLoading,
    hideContentLoading,
    isSyncLoading: syncState.isSyncLoading,
    syncActiveDrive: syncState.activeDrive,
    startSyncBarrier,
    clearSyncBarrier,
    reportTaskDone,
    isHeaderRightVisible,
    isHeaderRightExiting,
    showHeaderRight,
    hideHeaderRight,
    isHeaderTitleVisible,
    setHeaderTitleVisible: setIsHeaderTitleVisible,
    isSettingsClosing,
    closeSettings,
    hasServerConnection,
    setHasServerConnection,
    isInitialCheckDone,
    initialConnectionError,
    initialServerValues,
    serverConfig,
    setServerConfig,
    notifications,
    triggerNotification,
    dismissNotification,
    removeNotification,
    searchQuery,
    setSearchQuery,
    clearSearchQuery,
    isNewFolderOpen,
    openNewFolder,
    closeNewFolder,
    isRenameFolderOpen,
    renameTarget,
    openRenameFolder,
    closeRenameFolder,
    isGetInfoOpen,
    getInfoTarget,
    openGetInfo,
    closeGetInfo,
    isDeleteFolderOpen,
    deleteTarget,
    openDeleteFolder,
    closeDeleteFolder,
    isNewDownloadOpen,
    openNewDownload,
    closeNewDownload,
    sortBy,
    setSortBy,
    copiedItem,
    copiedItems,
    copyItem,
    copyItems,
    copyFolders,
    cutItem,
    cutItems,
    clearCopiedItem,
    clipboardItem: copiedItem,
    copyToClipboard: copyItem,
    clearClipboard: clearCopiedItem,
    activeCopyingJobs,
  }), [
    isSidebarOpen,
    isMobile,
    toggleSidebar,
    openSidebar,
    closeSidebar,
    sidebarWidth,
    isResizing,
    isResetting,
    startResizing,
    resetSidebarWidth,
    activeView,
    isContentLoading,
    showContentLoading,
    hideContentLoading,
    syncState.isSyncLoading,
    syncState.activeDrive,
    startSyncBarrier,
    clearSyncBarrier,
    reportTaskDone,
    isHeaderRightVisible,
    isHeaderRightExiting,
    showHeaderRight,
    hideHeaderRight,
    isHeaderTitleVisible,
    isSettingsClosing,
    closeSettings,
    hasServerConnection,
    isInitialCheckDone,
    initialConnectionError,
    initialServerValues,
    serverConfig,
    notifications,
    triggerNotification,
    dismissNotification,
    removeNotification,
    searchQuery,
    clearSearchQuery,
    isNewFolderOpen,
    openNewFolder,
    closeNewFolder,
    isRenameFolderOpen,
    renameTarget,
    openRenameFolder,
    closeRenameFolder,
    isGetInfoOpen,
    getInfoTarget,
    openGetInfo,
    closeGetInfo,
    isDeleteFolderOpen,
    deleteTarget,
    openDeleteFolder,
    closeDeleteFolder,
    isNewDownloadOpen,
    openNewDownload,
    closeNewDownload,
    sortBy,
    setSortBy,
    copiedItem,
    copiedItems,
    copyItem,
    copyItems,
    copyFolders,
    cutItem,
    cutItems,
    clearCopiedItem,
    activeCopyingJobs,
  ]);

  return (
    <LayoutContext.Provider value={contextValue}>
      {children}
    </LayoutContext.Provider>
  );
}

export default LayoutProvider;
