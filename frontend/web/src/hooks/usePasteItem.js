import { useState, useCallback, useEffect } from 'react';
import useLayout from './useLayout';
import { resolveCoordinatorHostPort } from '../utils/cookieUtils';
import {
  executeSingleItemOperation,
  executeBatchItemOperation,
  validateBatchMoveConstraints,
} from '../services/itemActionService';

/**
 * Xử lý sự kiện thành công sau khi batch paste hoặc batch move hoàn tất
 */
function handleBatchPasteSuccess({
  res,
  copiedItems,
  targetDestDrive,
  targetDestPath,
  isCut,
  clearCopiedItem,
  triggerNotification,
}) {
  window.dispatchEvent(new CustomEvent('refresh-tree'));
  window.dispatchEvent(new CustomEvent('refresh-contents'));

  if (isCut) {
    clearCopiedItem?.();
    copiedItems.forEach((item) => {
      if (item?.type === 'folder') {
        const itemPath = String(item?.path || item?.srcPath || '').trim();
        const itemName = item?.name || itemPath.split('/').filter(Boolean).pop();
        const finalNewPath = targetDestPath ? `${targetDestPath}/${itemName}` : itemName;
        window.dispatchEvent(
          new CustomEvent('folder-moved', {
            detail: {
              oldPath: itemPath,
              newPath: finalNewPath,
              drive: targetDestDrive,
            },
          })
        );
      }
    });

    const count = res.data?.moved_items || copiedItems.length;
    triggerNotification({
      type: 'success',
      title: 'Move Completed',
      message: `Moved ${count} item(s) successfully.`,
    });
  } else {
    const count = res.data?.success_count || copiedItems.length;
    triggerNotification({
      type: 'success',
      title: 'Paste Completed',
      message: `Pasted ${count} item(s) successfully.`,
    });
  }
}

/**
 * Chuẩn hóa định danh ổ đĩa
 */
function normalizeDriveName(drive) {
  if (!drive) return 'SSD';
  const s = String(drive).trim().toUpperCase();
  if (s === 'DRIVE-1') return 'HDD';
  if (s === 'DRIVE-2') return 'SSD';
  return s;
}

/**
 * Phân tích phần tử bị xung đột và trích xuất danh sách các mục còn lại trong hàng đợi
 * Tuân thủ Quy tắc 16 (Small Single-Purpose Helper)
 */
function findConflictingItemAndRemaining(copiedItems, conflictName) {
  if (!Array.isArray(copiedItems) || copiedItems.length === 0) {
    return { matchedItem: null, remainingItems: [] };
  }
  if (!conflictName) {
    return { matchedItem: copiedItems[0], remainingItems: copiedItems.slice(1) };
  }
  const cleanConflict = String(conflictName).trim().toLowerCase();
  const matchedIndex = copiedItems.findIndex((item) => {
    const itemPath = String(item?.path || item?.srcPath || '').trim().toLowerCase();
    const itemName = String(item?.name || itemPath.split('/').filter(Boolean).pop() || '').trim().toLowerCase();
    return (
      itemName === cleanConflict ||
      itemPath === cleanConflict ||
      itemPath.endsWith('/' + cleanConflict)
    );
  });

  if (matchedIndex === -1) {
    return { matchedItem: copiedItems[0], remainingItems: copiedItems.slice(1) };
  }

  return {
    matchedItem: copiedItems[matchedIndex],
    remainingItems: copiedItems.slice(matchedIndex + 1),
  };
}

/**
 * Suy đoán loại tệp (folder, picture, video)
 */
function inferItemType(item, fallbackName) {
  if (item?.type && item.type !== 'file') {
    return item.type;
  }
  const name = String(item?.name || fallbackName || '').toLowerCase();
  if (name.match(/\.(jpg|jpeg|png|gif|webp|bmp|heic|svg)$/i)) {
    return 'picture';
  }
  if (name.match(/\.(mp4|mkv|mov|avi|webm|flv|wmv)$/i)) {
    return 'video';
  }
  return item?.type || 'folder';
}

/**
 * Điều phối sự kiện mở Conflict Modal cho tác vụ dán hàng loạt
 * Tuân thủ Quy tắc 16 (Single-Purpose Dispatcher)
 */
function dispatchBatchConflictEvent({ res, copiedItems, srcDrive, targetDestDrive, targetDestPath, isCut }) {
  const conflictName = res.conflictItem || res.conflictData?.conflict_item || res.conflictData?.ConflictItem || '';
  const { matchedItem, remainingItems } = findConflictingItemAndRemaining(copiedItems, conflictName);

  const matchedPath = String(matchedItem?.path || matchedItem?.srcPath || conflictName).trim();
  const matchedName = matchedItem?.name || conflictName || matchedPath.split('/').filter(Boolean).pop() || 'Item';
  const matchedType = inferItemType(matchedItem, matchedName);
  const matchedDrive = normalizeDriveName(matchedItem?.drive || srcDrive);

  window.dispatchEvent(
    new CustomEvent('open-conflict-modal', {
      detail: {
        name: matchedName,
        type: matchedType,
        srcDrive: matchedDrive,
        srcPath: matchedPath,
        destDrive: normalizeDriveName(targetDestDrive),
        destPath: targetDestPath,
        mode: isCut ? 'cut' : 'copy',
        remainingItems,
      },
    })
  );
}

/**
 * Thực hiện dán hoặc di chuyển hàng loạt mục qua API
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16 (Function Decomposition & Extensibility)
 */
async function executeBatchPasteAction({
  host,
  port,
  copiedItems,
  srcDrive,
  targetDestDrive,
  targetDestPath,
  clearCopiedItem,
  triggerNotification,
}) {
  const isCut = copiedItems.some((item) => item?.mode === 'cut');
  const normSrcDrive = normalizeDriveName(srcDrive);
  const normDestDrive = normalizeDriveName(targetDestDrive);

  if (isCut) {
    const moveCheck = validateBatchMoveConstraints({
      copiedItems,
      srcDrive: normSrcDrive,
      targetDestDrive: normDestDrive,
      targetDestPath,
    });
    if (!moveCheck.valid) {
      triggerNotification({
        type: 'warning',
        title: moveCheck.warningTitle,
        message: moveCheck.warningMessage,
      });
      return false;
    }
  }

  try {
    const batchPayload = {
      items: copiedItems.map((item) => ({
        path: String(item?.path || item?.srcPath || '').trim(),
        type: inferItemType(item, item?.path || item?.srcPath),
        resolution: item?.resolution || '',
      })),
      src_drive: normSrcDrive,
      dest_drive: normDestDrive,
      dest_path: targetDestPath,
      dest_folder: targetDestPath,
      resolution: copiedItems[0]?.resolution || '',
    };

    const res = await executeBatchItemOperation(host, port, { isCut, batchPayload });

    if (!res.ok) {
      if (res.isConflict) {
        dispatchBatchConflictEvent({
          res,
          copiedItems,
          srcDrive: normSrcDrive,
          targetDestDrive: normDestDrive,
          targetDestPath,
          isCut,
        });
        return false;
      }

      triggerNotification({
        type: 'error',
        title: isCut ? 'Move Failed' : 'Paste Failed',
        message: res.error || (isCut ? 'Failed to move items.' : 'Failed to paste items.'),
      });
      return false;
    }

    handleBatchPasteSuccess({
      res,
      copiedItems,
      targetDestDrive,
      targetDestPath,
      isCut,
      clearCopiedItem,
      triggerNotification,
    });
    return true;
  } catch (err) {
    triggerNotification({
      type: 'error',
      title: isCut ? 'Move Error' : 'Paste Error',
      message: err.message || (isCut ? 'An unexpected error occurred while moving items.' : 'An unexpected error occurred while pasting items.'),
    });
    return false;
  } finally {
    // Hoàn tất chu kỳ gọi batch paste/move API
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
  const itemType = inferItemType(copiedItem, itemName);
  const isCut = copiedItem.mode === 'cut';
  const normSrcDrive = normalizeDriveName(srcDrive);
  const normDestDrive = normalizeDriveName(targetDestDrive);

  if (isCut) {
    const cleanSrc = srcPath.replace(/^\/+|\/+$/g, '');
    const srcParent = cleanSrc.includes('/') ? cleanSrc.substring(0, cleanSrc.lastIndexOf('/')) : '';
    const cleanDest = targetDestPath.replace(/^\/+|\/+$/g, '');
    if (normSrcDrive.toLowerCase() === normDestDrive.toLowerCase() && srcParent === cleanDest) {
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
      src_drive: normSrcDrive,
      src_path: srcPath,
      dest_drive: normDestDrive,
      dest_path: targetDestPath,
      type: itemType,
    };

    const res = await executeSingleItemOperation(host, port, { isCut, itemType, payload });

    if (!res.ok) {
      if (res.isConflict) {
        window.dispatchEvent(
          new CustomEvent('open-conflict-modal', {
            detail: {
              name: itemName,
              type: itemType,
              srcDrive: normSrcDrive,
              srcPath,
              destDrive: normDestDrive,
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
      const activeCopied = copiedItem || (Array.isArray(copiedItems) && copiedItems.length > 0 ? copiedItems[0] : null);
      const srcPath = String(activeCopied?.path || activeCopied?.srcPath || '').trim();
      const rawSrc = activeCopied?.drive || activeCopied?.srcDrive || (copiedItems[0]?.drive) || 'HDD';
      const srcDrive = normalizeDriveName(rawSrc);
      const hasMultiple = Array.isArray(copiedItems) && copiedItems.length > 1;

      if (!hasMultiple && (!activeCopied || !srcPath)) {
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

      const targetDestDrive = normalizeDriveName(destDrive || srcDrive || 'HDD');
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
            clearCopiedItem,
            triggerNotification,
          });
        }

        return await executeSingleItemPasteAction({
          host,
          port,
          copiedItem: activeCopied,
          srcDrive,
          srcPath,
          targetDestDrive,
          targetDestPath,
          clearCopiedItem,
          triggerNotification,
        });
      } catch (err) {
        triggerNotification({
          type: 'error',
          title: 'Paste Error',
          message: err.message || 'An unexpected error occurred while pasting items.',
        });
        return false;
      } finally {
        setIsPasting(false);
      }
    },
    [copiedItem, copiedItems, clearCopiedItem, hasServerConnection, serverConfig, triggerNotification]
  );

  // Lắng nghe sự kiện tiếp tục dán các mục còn lại trong hàng đợi sau khi giải quyết xung đột
  useEffect(() => {
    const handleResumeBatchPaste = async (e) => {
      const { items, destDrive, destPath, isCut, autoResolution } = e.detail || {};
      if (!Array.isArray(items) || items.length === 0) return;

      const { host, port } = resolveCoordinatorHostPort(serverConfig);
      if (!host || !port) return;

      const targetDestDrive = normalizeDriveName(destDrive || 'SSD');
      const targetDestPath = String(destPath || '').trim();

      const itemsToProcess = items.map((it) => ({
        ...it,
        mode: isCut ? 'cut' : (it.mode || 'copy'),
        resolution: autoResolution || it.resolution || '',
      }));

      try {
        await executeBatchPasteAction({
          host,
          port,
          copiedItems: itemsToProcess,
          srcDrive: itemsToProcess[0]?.drive || 'HDD',
          targetDestDrive,
          targetDestPath,
          clearCopiedItem,
          triggerNotification,
        });
      } catch (err) {
        triggerNotification({
          type: 'error',
          title: isCut ? 'Move Error' : 'Paste Error',
          message: err.message || 'An unexpected error occurred while resuming batch paste.',
        });
      } finally {
        // Hoàn tất chu kỳ tiếp tục dán hàng loạt
      }
    };

    window.addEventListener('resume-batch-paste', handleResumeBatchPaste);
    return () => {
      window.removeEventListener('resume-batch-paste', handleResumeBatchPaste);
    };
  }, [serverConfig, clearCopiedItem, triggerNotification]);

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
