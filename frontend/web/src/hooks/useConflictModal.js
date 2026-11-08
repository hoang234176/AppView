import { useState, useCallback, useEffect } from 'react';
import useLayout from './useLayout';
import { copyFolderApi, moveFolderApi } from '../api/apiCoordinator';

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

  // Xử lý phím tắt ESC để đóng bảng
  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    },
    [handleClose]
  );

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
      const res = isCut
        ? await moveFolderApi(host, port, payload)
        : await copyFolderApi(host, port, payload);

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
    handleOpen,
    handleClose,
    handleKeyDown,
    handleKeepBoth,
  };
}
