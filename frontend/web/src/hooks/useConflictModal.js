import { useState, useCallback, useEffect } from 'react';
import useLayout from './useLayout';
import {
  copyFolderApi,
  copyPictureApi,
  copyVideoApi,
  moveFolderApi,
  movePictureApi,
  moveVideoApi,
} from '../api/api';

/**
 * Phân giải API tương ứng với từng loại tệp và hành động
 * Tuân thủ Quy tắc 8 (try...catch...finally)
 */
async function resolveConflictApi(host, port, payload, isCut, itemType) {
  try {
    if (isCut) {
      if (itemType === 'picture') {
        return await movePictureApi(host, port, payload);
      }
      if (itemType === 'video') {
        return await moveVideoApi(host, port, payload);
      }
      return await moveFolderApi(host, port, payload);
    }
    if (itemType === 'picture') {
      return await copyPictureApi(host, port, payload);
    }
    if (itemType === 'video') {
      return await copyVideoApi(host, port, payload);
    }
    return await copyFolderApi(host, port, payload);
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error resolving conflict.',
    };
  } finally {
    // Hoàn tất phân giải yêu cầu giải quyết xung đột
  }
}

/**
 * Xác thực tính hợp lệ của hành động xung đột tại vị trí cha
 * Tuân thủ Quy tắc 16 (Validation Helper)
 */
function validateConflictAction(isSameFolder, resolution) {
  if (isSameFolder && resolution !== 'keep_both') {
    const actionLabel = resolution === 'replace' ? 'replace' : 'merge';
    return {
      valid: false,
      title: `Cannot ${resolution === 'replace' ? 'Replace' : 'Merge'}`,
      message: `Cannot ${actionLabel} a folder with itself in the same location.`,
    };
  }
  return { valid: true };
}

/**
 * Tạo payload cho yêu cầu giải quyết xung đột
 * Tuân thủ Quy tắc 16 (Formatting Helper)
 */
function buildConflictPayload(conflictData, resolution) {
  return {
    src_drive: conflictData.srcDrive,
    src_path: conflictData.srcPath,
    dest_drive: conflictData.destDrive,
    dest_path: conflictData.destPath,
    type: conflictData.type || 'folder',
    resolution,
  };
}

/**
 * Xác định tiêu đề thông báo lỗi khi thao tác thất bại
 */
function resolveConflictFailedTitle(isCut, resolution) {
  if (isCut) return 'Move Failed';
  if (resolution === 'replace') return 'Replace Failed';
  if (resolution === 'merge') return 'Merge Failed';
  return 'Copy Failed';
}

/**
 * Điều phối phát sự kiện khi giải quyết xung đột thành công
 * Tuân thủ Quy tắc 16 (Dispatching Helper)
 */
function dispatchConflictSuccess(isCut, clearCopiedItem) {
  window.dispatchEvent(new CustomEvent('refresh-tree'));
  window.dispatchEvent(new CustomEvent('refresh-contents'));
  if (isCut && clearCopiedItem) {
    clearCopiedItem();
  }
}

/**
 * Điều phối sự kiện sau khi giải quyết xung đột thành công
 * Hỗ trợ tiếp tục dán các mục còn lại trong hàng đợi (Batch continuation)
 * Tuân thủ Quy tắc 16 (Single-Purpose Dispatcher)
 */
function handleConflictResolutionSuccess({
  isCut,
  clearCopiedItem,
  conflictData,
  resolution,
  triggerNotification,
}) {
  const remainingItems = Array.isArray(conflictData.remainingItems) ? conflictData.remainingItems : [];

  if (remainingItems.length > 0) {
    window.dispatchEvent(new CustomEvent('refresh-contents'));

    window.dispatchEvent(
      new CustomEvent('resume-batch-paste', {
        detail: {
          items: remainingItems,
          destDrive: conflictData.destDrive,
          destPath: conflictData.destPath,
          isCut,
          autoResolution: resolution === 'replace' ? 'replace' : '',
        },
      })
    );
  } else {
    dispatchConflictSuccess(isCut, clearCopiedItem);
    triggerNotification?.({
      type: 'success',
      title: isCut ? 'Move Completed' : 'Paste Completed',
      message: isCut ? 'Item moved successfully.' : 'Item pasted successfully.',
    });
  }
}

/**
 * Điều phối thực hiện hành động giải quyết xung đột (Replace All / Merge / Keep Both)
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16 (Function Decomposition & Extensibility)
 */
async function executeConflictResolutionAction({
  resolution,
  conflictData,
  isSameFolder,
  serverConfig,
  handleClose,
  triggerNotification,
  clearCopiedItem,
  setIsResolving,
}) {
  const validation = validateConflictAction(isSameFolder, resolution);
  if (!validation.valid) {
    triggerNotification?.({
      type: 'error',
      title: validation.title,
      message: validation.message,
    });
    return;
  }

  setIsResolving(true);
  try {
    const host = serverConfig?.coordinator?.host;
    const port = serverConfig?.coordinator?.port;
    const payload = buildConflictPayload(conflictData, resolution);

    handleClose();

    const isCut = conflictData.mode === 'cut';
    const res = await resolveConflictApi(host, port, payload, isCut, conflictData.type);

    if (!res.ok) {
      triggerNotification?.({
        type: 'error',
        title: resolveConflictFailedTitle(isCut, resolution),
        message: res.error || `Failed to ${resolution} item.`,
      });
    } else {
      handleConflictResolutionSuccess({
        isCut,
        clearCopiedItem,
        conflictData,
        resolution,
        triggerNotification,
      });
    }
  } catch (err) {
    triggerNotification?.({
      type: 'error',
      title: 'Connection Error',
      message: err.message || 'Unable to connect to Server.',
    });
  } finally {
    setIsResolving(false);
  }
}

/**
 * Custom Hook quản lý trạng thái hiển thị và hành động giải quyết xung đột trùng tên (Item Conflict Modal)
 * Tuân thủ Quy tắc 8, 9, 10, 13, 14, 15 và 16 của frontend/web/AGENTS.md
 */
export default function useConflictModal() {
  const { serverConfig, triggerNotification, clearCopiedItem } = useLayout();
  const [isOpen, setIsOpen] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [conflictData, setConflictData] = useState({
    name: 'Fancam',
    type: 'folder',
    srcDrive: 'HDD',
    srcPath: '',
    destDrive: 'HDD',
    destPath: '',
    mode: 'copy',
    remainingItems: [],
  });

  const handleOpen = useCallback((data = {}) => {
    setConflictData({
      name: data.name || 'Untitled',
      type: data.type || 'folder',
      srcDrive: data.srcDrive || 'HDD',
      srcPath: data.srcPath || '',
      destDrive: data.destDrive || 'HDD',
      destPath: data.destPath || '',
      mode: data.mode || 'copy',
      remainingItems: Array.isArray(data.remainingItems) ? data.remainingItems : [],
    });
    setIsOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setIsOpen(false);
    window.dispatchEvent(new CustomEvent('refresh-contents'));
  }, []);

  // Kiểm tra xem có đang thao tác trong cùng một thư mục cha không (dán tại chỗ)
  const cleanSrc = String(conflictData?.srcPath || '').replace(/^\/+|\/+$/g, '');
  const srcParent = cleanSrc.includes('/') ? cleanSrc.substring(0, cleanSrc.lastIndexOf('/')) : '';
  const cleanDest = String(conflictData?.destPath || '').replace(/^\/+|\/+$/g, '');
  const isSameFolder =
    String(conflictData?.srcDrive || 'HDD').toLowerCase() === String(conflictData?.destDrive || 'HDD').toLowerCase() &&
    srcParent === cleanDest;

  // Xử lý phím tắt ESC để đóng bảng
  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    },
    [handleClose]
  );

  // Xử lý hành động Replace All: Thay thế toàn bộ thư mục đích cũ bằng thư mục mới
  const handleReplaceAll = useCallback(() => {
    if (isResolving) return;
    executeConflictResolutionAction({
      resolution: 'replace',
      conflictData,
      isSameFolder,
      serverConfig,
      handleClose,
      triggerNotification,
      clearCopiedItem,
      setIsResolving,
    });
  }, [isResolving, conflictData, isSameFolder, serverConfig, handleClose, triggerNotification, clearCopiedItem]);

  // Xử lý hành động Merge: Ghi đè hợp nhất (chỉ chép tệp mới/khác biệt, giữ nguyên tệp không trùng)
  const handleMerge = useCallback(() => {
    if (isResolving) return;
    executeConflictResolutionAction({
      resolution: 'merge',
      conflictData,
      isSameFolder,
      serverConfig,
      handleClose,
      triggerNotification,
      clearCopiedItem,
      setIsResolving,
    });
  }, [isResolving, conflictData, isSameFolder, serverConfig, handleClose, triggerNotification, clearCopiedItem]);

  // Xử lý hành động Keep Both: Sao chép/Di chuyển với tên mới được tự động gắn số thứ tự (ví dụ: "Fancam (1)")
  const handleKeepBoth = useCallback(() => {
    if (isResolving) return;
    executeConflictResolutionAction({
      resolution: 'keep_both',
      conflictData,
      isSameFolder,
      serverConfig,
      handleClose,
      triggerNotification,
      clearCopiedItem,
      setIsResolving,
    });
  }, [isResolving, conflictData, isSameFolder, serverConfig, handleClose, triggerNotification, clearCopiedItem]);

  // Lắng nghe sự kiện mở modal từ hệ thống
  useEffect(() => {
    const handleOpenEvent = (e) => {
      handleOpen(e.detail || {});
    };

    window.addEventListener('open-conflict-modal', handleOpenEvent);
    return () => {
      window.removeEventListener('open-conflict-modal', handleOpenEvent);
    };
  }, [handleOpen]);

  return {
    isOpen,
    isResolving,
    conflictData,
    isSameFolder,
    handleOpen,
    handleClose,
    handleKeyDown,
    handleMerge,
    handleReplaceAll,
    handleKeepBoth,
  };
}
