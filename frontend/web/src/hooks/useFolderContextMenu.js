import { useState, useRef, useEffect, useCallback } from 'react';
import useLayout from './useLayout';
import usePasteItem from './usePasteItem';

/**
 * Tính toán tọa độ menu giới hạn trong viewport
 * Tuân thủ Quy tắc 16
 */
function calculateBoundedMenuPosition({ clientX, clientY, windowWidth, windowHeight }) {
  const menuWidth = 240;
  const approxHeight = 280;
  const x = Math.min(clientX, windowWidth - menuWidth - 12);
  const y = Math.min(clientY, windowHeight - approxHeight - 12);

  return {
    x: Math.max(12, x),
    y: Math.max(12, y),
  };
}

/**
 * Điều phối các hành động từ Context Menu
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16 (Function Decomposition & Extensibility)
 */
async function dispatchContextMenuAction({
  actionKey,
  folder,
  selectedItems,
  cutItem,
  cutItems,
  copyItem,
  copyItems,
  copyFolders,
  copyToClipboard,
  canPaste,
  isPasting,
  handlePaste,
  openRenameFolder,
  openGetInfo,
  openDeleteFolder,
}) {
  if (!folder) return;

  try {
    switch (actionKey) {
      case 'cut':
        if (selectedItems.length > 1) {
          cutItems?.(selectedItems);
        } else {
          cutItem?.(folder);
        }
        break;

      case 'copy':
        if (selectedItems.length > 1) {
          const doCopy = copyItems || copyFolders;
          doCopy?.(selectedItems);
        } else if (copyItem) {
          copyItem(folder);
        } else if (copyToClipboard) {
          copyToClipboard(folder);
        }
        break;

      case 'paste':
        if (!canPaste || isPasting) return;
        try {
          const targetDrive = folder.drive || 'HDD';
          const targetPath = folder.path || '';
          await handlePaste(targetDrive, targetPath);
        } catch {
          // Lỗi đã được xử lý an toàn và thông báo trong usePasteItem
        } finally {
          // Hoàn tất chu kỳ gọi paste từ Context Menu
        }
        break;

      case 'rename':
        if (!folder.type || folder.type === 'folder') {
          openRenameFolder?.(folder);
        }
        break;

      case 'info':
        openGetInfo?.(folder);
        break;

      case 'delete':
        if (selectedItems && selectedItems.length > 1) {
          openDeleteFolder?.({
            items: selectedItems,
            drive: folder.drive,
          });
        } else {
          openDeleteFolder?.(folder);
        }
        break;

      default:
        break;
    }
  } catch (err) {
    console.error('[dispatchContextMenuAction] Error executing action:', err);
  } finally {
    // Hoàn tất điều phối hành động Context Menu
  }
}

/**
 * Custom Hook quản lý trạng thái, tọa độ hiển thị và sự kiện của FolderContextMenu
 * Tuân thủ Quy tắc 8, 9, 10, 14, 15 và 16 của frontend/web/AGENTS.md
 */
export default function useFolderContextMenu() {
  const { openRenameFolder, openGetInfo, openDeleteFolder, copyItem, copyItems, cutItem, cutItems, copyToClipboard, copyFolders } = useLayout();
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
      const boundedPos = calculateBoundedMenuPosition({
        clientX,
        clientY,
        windowWidth: window.innerWidth,
        windowHeight: window.innerHeight,
      });

      setMenuPos(boundedPos);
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
      try {
        await dispatchContextMenuAction({
          actionKey,
          folder,
          selectedItems,
          cutItem,
          cutItems,
          copyItem,
          copyItems,
          copyFolders,
          copyToClipboard,
          canPaste,
          isPasting,
          handlePaste,
          openRenameFolder,
          openGetInfo,
          openDeleteFolder,
        });
      } catch (err) {
        console.error('[useFolderContextMenu] Error dispatching context menu action:', err);
      } finally {
        // Hoàn tất xử lý hành động từ Context Menu
      }
    },
    [handleClose, selectedItems, cutItem, cutItems, copyItem, copyItems, copyFolders, copyToClipboard, canPaste, isPasting, handlePaste, openRenameFolder, openGetInfo, openDeleteFolder]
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
