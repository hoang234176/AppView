import { useState, useCallback, useEffect } from 'react';
import useLayout from './useLayout';
import {
  copyFolderApi,
  copyPictureApi,
  copyVideoApi,
  moveFolderApi,
  movePictureApi,
  moveVideoApi,
} from '../api/apiCoordinator';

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
 * Custom Hook quản lý trạng thái hiển thị và hành động giải quyết xung đột trùng tên (Item Conflict Modal)
 * Tuân thủ Quy tắc 8, 9, 10, 13, 14 và 15 của frontend/web/AGENTS.md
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
    });
    setIsOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setIsOpen(false);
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
  const handleReplaceAll = useCallback(async () => {
    if (isResolving) return;

    // Báo lỗi sớm ngay tại client nếu sao chép và dán cùng vị trí cha
    if (isSameFolder) {
      triggerNotification({
        type: 'error',
        title: 'Cannot Replace',
        message: 'Cannot replace a folder with itself in the same location.',
      });
      return;
    }

    setIsResolving(true);
    try {
      const host = serverConfig?.coordinator?.host;
      const port = serverConfig?.coordinator?.port;
      const payload = {
        src_drive: conflictData.srcDrive,
        src_path: conflictData.srcPath,
        dest_drive: conflictData.destDrive,
        dest_path: conflictData.destPath,
        type: conflictData.type || 'folder',
        resolution: 'replace',
      };

      handleClose();

      const isCut = conflictData.mode === 'cut';
      const res = await resolveConflictApi(host, port, payload, isCut, conflictData.type);

      if (!res.ok) {
        triggerNotification({
          type: 'error',
          title: isCut ? 'Move Failed' : 'Replace Failed',
          message: res.error || 'Failed to replace item.',
        });
      } else {
        window.dispatchEvent(new CustomEvent('refresh-tree'));
        window.dispatchEvent(new CustomEvent('refresh-contents'));
        if (isCut && clearCopiedItem) {
          clearCopiedItem();
        }
      }
    } catch (err) {
      triggerNotification({
        type: 'error',
        title: 'Connection Error',
        message: err.message || 'Unable to connect to Server.',
      });
    } finally {
      setIsResolving(false);
    }
  }, [isResolving, isSameFolder, serverConfig, conflictData, handleClose, triggerNotification, clearCopiedItem]);

  // Xử lý hành động Merge: Ghi đè hợp nhất (chỉ chép tệp mới/khác biệt, giữ nguyên tệp không trùng)
  const handleMerge = useCallback(async () => {
    if (isResolving) return;

    // Báo lỗi sớm ngay tại client nếu sao chép và dán cùng vị trí cha
    if (isSameFolder) {
      triggerNotification({
        type: 'error',
        title: 'Cannot Merge',
        message: 'Cannot merge a folder with itself in the same location.',
      });
      return;
    }

    setIsResolving(true);
    try {
      const host = serverConfig?.coordinator?.host;
      const port = serverConfig?.coordinator?.port;
      const payload = {
        src_drive: conflictData.srcDrive,
        src_path: conflictData.srcPath,
        dest_drive: conflictData.destDrive,
        dest_path: conflictData.destPath,
        type: conflictData.type || 'folder',
        resolution: 'merge',
      };

      handleClose();

      const isCut = conflictData.mode === 'cut';
      const res = await resolveConflictApi(host, port, payload, isCut, conflictData.type);

      if (!res.ok) {
        triggerNotification({
          type: 'error',
          title: isCut ? 'Move Failed' : 'Merge Failed',
          message: res.error || 'Failed to merge items.',
        });
      } else {
        window.dispatchEvent(new CustomEvent('refresh-tree'));
        window.dispatchEvent(new CustomEvent('refresh-contents'));
        if (isCut && clearCopiedItem) {
          clearCopiedItem();
        }
      }
    } catch (err) {
      triggerNotification({
        type: 'error',
        title: 'Connection Error',
        message: err.message || 'Unable to connect to Server.',
      });
    } finally {
      setIsResolving(false);
    }
  }, [isResolving, isSameFolder, serverConfig, conflictData, handleClose, triggerNotification, clearCopiedItem]);

  // Xử lý hành động Keep Both: Sao chép/Di chuyển với tên mới được tự động gắn số thứ tự (ví dụ: "Fancam (1)")
  const handleKeepBoth = useCallback(async () => {
    if (isResolving) return;
    setIsResolving(true);

    try {
      const host = serverConfig?.coordinator?.host;
      const port = serverConfig?.coordinator?.port;
      const payload = {
        src_drive: conflictData.srcDrive,
        src_path: conflictData.srcPath,
        dest_drive: conflictData.destDrive,
        dest_path: conflictData.destPath,
        type: conflictData.type || 'folder',
        resolution: 'keep_both',
      };

      // Đóng modal ngay để người dùng thấy rõ tiến trình hiển thị trên UI cây thư mục
      handleClose();

      const isCut = conflictData.mode === 'cut';
      const res = await resolveConflictApi(host, port, payload, isCut, conflictData.type);

      if (!res.ok) {
        triggerNotification({
          type: 'error',
          title: isCut ? 'Move Failed' : 'Copy Failed',
          message: res.error || 'Failed to keep both items.',
        });
      } else {
        window.dispatchEvent(new CustomEvent('refresh-tree'));
        window.dispatchEvent(new CustomEvent('refresh-contents'));
        if (isCut && clearCopiedItem) {
          clearCopiedItem();
        }
      }
    } catch (err) {
      triggerNotification({
        type: 'error',
        title: 'Connection Error',
        message: err.message || 'Unable to connect to Server.',
      });
    } finally {
      setIsResolving(false);
    }
  }, [isResolving, serverConfig, conflictData, handleClose, triggerNotification, clearCopiedItem]);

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
