import { useState, useRef, useEffect, useCallback } from 'react';
import useLayout from './useLayout';
import usePasteItem from './usePasteItem';

/**
 * Custom Hook quản lý trạng thái, tọa độ hiển thị và sự kiện của FolderContextMenu
 * Tuân thủ Quy tắc 8, 9, 10, 14 và 15 của frontend/web/AGENTS.md
 */
export default function useFolderContextMenu() {
  const { openRenameFolder, openGetInfo, openDeleteFolder, copyItem, copyItems, cutItem, copyToClipboard, copyFolders } = useLayout();
  const { canPaste, isPasting, copiedCount, handlePaste } = usePasteItem();
  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ x: 0, y: 0 });
  const [targetFolder, setTargetFolder] = useState(null);
  const [selectedItems, setSelectedItems] = useState([]);
  const menuRef = useRef(null);

  const handleClose = useCallback(() => {
    setIsOpen(false);
    setTargetFolder(null);
    setSelectedItems([]);
    window.dispatchEvent(new CustomEvent('folder-context-menu-closed'));
  }, []);

  // Lắng nghe sự kiện mở menu từ click chuột phải vào thư mục
  useEffect(() => {
    const handleOpen = (e) => {
      const { clientX, clientY, target, selectedItems: items } = e.detail || {};
      const menuWidth = 240;
      const approxHeight = 280;

      // Giới hạn trong khung nhìn (Viewport bounding)
      const x = Math.min(clientX, window.innerWidth - menuWidth - 12);
      const y = Math.min(clientY, window.innerHeight - approxHeight - 12);

      setMenuPos({
        x: Math.max(12, x),
        y: Math.max(12, y),
      });
      setTargetFolder(target || null);
      setSelectedItems(items || (target ? [target] : []));
      setIsOpen(true);
    };

    const handleExternalClose = () => {
      handleClose();
    };

    window.addEventListener('open-folder-context-menu', handleOpen);
    window.addEventListener('close-folder-context-menu', handleExternalClose);
    window.addEventListener('open-more-menu', handleExternalClose);
    window.addEventListener('close-more-menu', handleExternalClose);

    return () => {
      window.removeEventListener('open-folder-context-menu', handleOpen);
      window.removeEventListener('close-folder-context-menu', handleExternalClose);
      window.removeEventListener('open-more-menu', handleExternalClose);
      window.removeEventListener('close-more-menu', handleExternalClose);
    };
  }, [handleClose]);

  // Đóng menu khi click ra ngoài, cuộn trang hoặc bấm Escape
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e) => {
      if (menuRef.current && menuRef.current.contains(e.target)) return;
      handleClose();
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };

    const handleScroll = () => {
      handleClose();
    };

    const handleResize = () => {
      handleClose();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen, handleClose]);

  // Xử lý các hành động trên menu
  const handleAction = useCallback(
    async (actionKey, folder) => {
      handleClose();
      if (actionKey === 'cut' && folder) {
        if (cutItem) {
          cutItem(folder);
        }
      } else if (actionKey === 'copy' && folder) {
        if (selectedItems.length > 1) {
          const doCopy = copyItems || copyFolders;
          if (doCopy) {
            doCopy(selectedItems);
          }
        } else if (copyItem) {
          copyItem(folder);
        } else if (copyToClipboard) {
          copyToClipboard(folder);
        }
      } else if (actionKey === 'paste' && folder) {
        if (!canPaste || isPasting) return;
        const targetDrive = folder.drive || 'HDD';
        const targetPath = folder.path || '';
        try {
          await handlePaste(targetDrive, targetPath);
        } catch {
          // Lỗi đã được xử lý an toàn và thông báo trong usePasteItem
        } finally {
          // Hoàn tất chu kỳ gọi paste từ Context Menu
        }
      } else if (actionKey === 'rename' && folder) {
        const isFolder = !folder.type || folder.type === 'folder';
        if (isFolder) {
          openRenameFolder(folder);
        }
      } else if (actionKey === 'info' && folder) {
        openGetInfo(folder);
      } else if (actionKey === 'delete' && folder) {
        openDeleteFolder(folder);
      }
    },
    [handleClose, cutItem, copyItem, copyItems, copyFolders, copyToClipboard, selectedItems, openRenameFolder, openGetInfo, openDeleteFolder, canPaste, isPasting, handlePaste]
  );

  return {
    isOpen,
    menuPos,
    targetFolder,
    selectedItems,
    menuRef,
    canPaste,
    isPasting,
    copiedCount,
    handleClose,
    handleAction,
  };
}
