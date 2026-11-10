import { useState, useCallback } from 'react';
import useLayout from './useLayout';
import {
  copyFolderApi,
  copyPictureApi,
  copyVideoApi,
  copyBatchApi,
  moveFolderApi,
  movePictureApi,
  moveVideoApi,
} from '../api/apiCoordinator';
import { resolveCoordinatorHostPort } from '../utils/cookieUtils';

/**
 * Thực hiện dán hàng loạt mục (thư mục, ảnh, video) qua API POST /api/v1/copy/batch
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16 (Function Decomposition & Extensibility)
 */
async function executeBatchPasteAction({
  host,
  port,
  copiedItems,
  srcDrive,
  targetDestDrive,
  targetDestPath,
  triggerNotification,
}) {
  try {
    const batchPayload = {
      items: copiedItems.map((item) => ({
        path: String(item?.path || item?.srcPath || '').trim(),
        type: item?.type || 'folder',
      })),
      src_drive: srcDrive,
      dest_drive: targetDestDrive,
      dest_path: targetDestPath,
    };

    const res = await copyBatchApi(host, port, batchPayload);

    if (!res.ok) {
      if (res.isConflict) {
        const conflictItem = res.conflictItem || 'Item';
        window.dispatchEvent(
          new CustomEvent('open-conflict-modal', {
            detail: {
              name: conflictItem,
              type: 'folder',
              srcDrive,
              srcPath: conflictItem,
              destDrive: targetDestDrive,
              destPath: targetDestPath,
              mode: 'copy',
            },
          })
        );
        return false;
      }

      triggerNotification({
        type: 'error',
        title: 'Paste Failed',
        message: res.error || 'Failed to paste items.',
      });
      return false;
    }

    window.dispatchEvent(new CustomEvent('refresh-tree'));
    window.dispatchEvent(new CustomEvent('refresh-contents'));

    const count = res.data?.success_count || copiedItems.length;
    triggerNotification({
      type: 'success',
      title: 'Paste Completed',
      message: `Pasted ${count} item(s) successfully.`,
    });
    return true;
  } catch (err) {
    triggerNotification({
      type: 'error',
      title: 'Paste Error',
      message: err.message || 'An unexpected error occurred while pasting items.',
    });
    return false;
  } finally {
    // Hoàn tất chu kỳ gọi batch copy API
  }
}

/**
 * Điều phối gọi API tương ứng với từng loại tệp (ảnh, video, thư mục) và hành động (cut/copy)
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16 (Small Single-Purpose Functions)
 */
async function dispatchSingleItemApi(host, port, payload, isCut, itemType) {
  try {
    if (isCut) {
      if (itemType === 'picture') return await movePictureApi(host, port, payload);
      if (itemType === 'video') return await moveVideoApi(host, port, payload);
      return await moveFolderApi(host, port, payload);
    }
    if (itemType === 'picture') return await copyPictureApi(host, port, payload);
    if (itemType === 'video') return await copyVideoApi(host, port, payload);
    return await copyFolderApi(host, port, payload);
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error executing item operation.',
    };
  } finally {
    // Hoàn tất chu kỳ dispatch API đơn lẻ
  }
}

/**
 * Thực hiện dán mục đơn lẻ (hỗ trợ cả copy và cut cho thư mục, ảnh, video)
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16
 */
async function executeSingleItemPasteAction({
  host,
  port,
  copiedItem,
  srcDrive,
  srcPath,
  targetDestDrive,
  targetDestPath,
  clearCopiedItem,
  triggerNotification,
}) {
  const itemName = copiedItem.name || (srcPath ? srcPath.split('/').filter(Boolean).pop() : 'Untitled');
  const itemType = copiedItem.type || 'folder';
  const isCut = copiedItem.mode === 'cut';

  if (isCut) {
    const cleanSrc = srcPath.replace(/^\/+|\/+$/g, '');
    const srcParent = cleanSrc.includes('/') ? cleanSrc.substring(0, cleanSrc.lastIndexOf('/')) : '';
    const cleanDest = targetDestPath.replace(/^\/+|\/+$/g, '');
    if (srcDrive.toLowerCase() === targetDestDrive.toLowerCase() && srcParent === cleanDest) {
      triggerNotification({
        type: 'warning',
        title: 'Same Location',
        message: 'Source and destination are the same.',
      });
      return false;
    }
  }

  try {
    const payload = {
      src_drive: srcDrive,
      src_path: srcPath,
      dest_drive: targetDestDrive,
      dest_path: targetDestPath,
      type: itemType,
    };

    const res = await dispatchSingleItemApi(host, port, payload, isCut, itemType);

    if (!res.ok) {
      if (res.isConflict) {
        window.dispatchEvent(
          new CustomEvent('open-conflict-modal', {
            detail: {
              name: itemName,
              type: itemType,
              srcDrive,
              srcPath,
              destDrive: targetDestDrive,
              destPath: targetDestPath,
              mode: isCut ? 'cut' : 'copy',
            },
          })
        );
        return false;
      }

      triggerNotification({
        type: 'error',
        title: isCut ? 'Move Failed' : 'Paste Failed',
        message: res.error || (isCut ? `Failed to move "${itemName}".` : `Failed to paste "${itemName}".`),
      });
      return false;
    }

    window.dispatchEvent(new CustomEvent('refresh-tree'));
    window.dispatchEvent(new CustomEvent('refresh-contents'));

    if (isCut) {
      clearCopiedItem();
      if (itemType === 'folder') {
        const finalNewPath = targetDestPath ? `${targetDestPath}/${itemName}` : itemName;
        window.dispatchEvent(
          new CustomEvent('folder-moved', {
            detail: {
              oldPath: srcPath,
              newPath: finalNewPath,
              drive: targetDestDrive,
            },
          })
        );
      }
      triggerNotification({
        type: 'success',
        title: 'Moved Successfully',
        message: `Moved "${itemName}" successfully.`,
      });
    } else {
      triggerNotification({
        type: 'success',
        title: 'Pasted Successfully',
        message: `Pasted "${itemName}" successfully.`,
      });
    }

    return true;
  } catch (err) {
    triggerNotification({
      type: 'error',
      title: isCut ? 'Move Failed' : 'Paste Failed',
      message: err.message || (isCut ? 'An unexpected error occurred while moving.' : 'An unexpected error occurred while pasting.'),
    });
    return false;
  } finally {
    // Hoàn tất chu kỳ gọi single item paste
  }
}

/**
 * Custom Hook quản lý hành động Paste (Sao chép hoặc Di chuyển thư mục/tập tin đến vị trí đích qua API)
 * Quản lý trạng thái sao chép/di chuyển chuẩn xác từ Backend qua WebSocket (không giả lập UI)
 * Tuân thủ Quy tắc 8 (try...catch...finally), 9, 10, 13, 14, 15 và 16 của frontend/web/AGENTS.md
 */
export default function usePasteItem() {
  const {
    serverConfig,
    hasServerConnection,
    triggerNotification,
    copiedItem,
    copiedItems = [],
    clearCopiedItem,
  } = useLayout();

  const [isPasting, setIsPasting] = useState(false);

  const handlePaste = useCallback(
    async (destDrive, destPath) => {
      const srcPath = String(copiedItem?.path || copiedItem?.srcPath || '').trim();
      const srcDrive = String(copiedItem?.drive || copiedItem?.srcDrive || 'HDD').trim();
      const hasMultiple = Array.isArray(copiedItems) && copiedItems.length > 1;

      if (!hasMultiple && (!copiedItem || !srcPath)) {
        triggerNotification({
          type: 'warning',
          title: 'No Item in Clipboard',
          message: 'Please cut or copy a folder or file first before pasting.',
        });
        return false;
      }

      if (!hasServerConnection) {
        triggerNotification({
          type: 'error',
          title: 'Not Connected',
          message: 'Server is not connected. Please check Server Connection settings.',
        });
        return false;
      }

      const { host, port } = resolveCoordinatorHostPort(serverConfig);
      if (!host || !port) {
        triggerNotification({
          type: 'error',
          title: 'Configuration Error',
          message: 'Server host or port is missing from session.',
        });
        return false;
      }

      const targetDestDrive = String(destDrive || srcDrive || 'HDD').trim();
      const targetDestPath = String(destPath || '').trim();

      setIsPasting(true);
      try {
        if (hasMultiple) {
          return await executeBatchPasteAction({
            host,
            port,
            copiedItems,
            srcDrive,
            targetDestDrive,
            targetDestPath,
            triggerNotification,
          });
        }

        return await executeSingleItemPasteAction({
          host,
          port,
          copiedItem,
          srcDrive,
          srcPath,
          targetDestDrive,
          targetDestPath,
          clearCopiedItem,
          triggerNotification,
        });
      } finally {
        setIsPasting(false);
      }
    },
    [copiedItem, copiedItems, clearCopiedItem, hasServerConnection, serverConfig, triggerNotification]
  );

  const copiedCount = Array.isArray(copiedItems) && copiedItems.length > 0 ? copiedItems.length : (copiedItem ? 1 : 0);

  return {
    isPasting,
    canPaste: Boolean((copiedItem && (copiedItem.path || copiedItem.srcPath)) || (Array.isArray(copiedItems) && copiedItems.length > 0)),
    copiedItem,
    copiedItems,
    copiedCount,
    clipboardItem: copiedItem,
    handlePaste,
  };
}
