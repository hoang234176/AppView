import { useState, useCallback } from 'react';
import useLayout from './useLayout';
import {
  copyFolderApi,
  copyPictureApi,
  copyVideoApi,
  moveFolderApi,
  movePictureApi,
  moveVideoApi,
} from '../api/apiCoordinator';
import { resolveCoordinatorHostPort } from '../utils/cookieUtils';

/**
 * Custom Hook quản lý hành động Paste (Sao chép hoặc Di chuyển thư mục/tập tin đến vị trí đích qua API)
 * Quản lý trạng thái sao chép/di chuyển chuẩn xác từ Backend qua WebSocket (không giả lập UI)
 * Tuân thủ Quy tắc 8 (try...catch...finally), 9, 10, 13, 14 và 15 của frontend/web/AGENTS.md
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

      // Xử lý dán nhiều thư mục cùng lúc (Multi-folder Paste)
      if (Array.isArray(copiedItems) && copiedItems.length > 1) {
        setIsPasting(true);
        try {
          let successCount = 0;
          for (const item of copiedItems) {
            const itemSrcPath = String(item?.path || item?.srcPath || '').trim();
            const itemSrcDrive = String(item?.drive || item?.srcDrive || 'HDD').trim();
            const itName = item.name || (itemSrcPath ? itemSrcPath.split('/').filter(Boolean).pop() : 'Untitled');

            const payload = {
              src_drive: itemSrcDrive,
              src_path: itemSrcPath,
              dest_drive: targetDestDrive,
              dest_path: targetDestPath,
              type: 'folder',
            };

            const res = await copyFolderApi(host, port, payload);
            if (res.ok) {
              successCount += 1;
            } else if (res.isConflict) {
              window.dispatchEvent(
                new CustomEvent('open-conflict-modal', {
                  detail: {
                    name: itName,
                    type: 'folder',
                    srcDrive: itemSrcDrive,
                    srcPath: itemSrcPath,
                    destDrive: targetDestDrive,
                    destPath: targetDestPath,
                    mode: 'copy',
                  },
                })
              );
              break;
            } else {
              triggerNotification({
                type: 'error',
                title: 'Paste Failed',
                message: res.error || `Failed to paste "${itName}".`,
              });
              break;
            }
          }

          window.dispatchEvent(new CustomEvent('refresh-tree'));
          window.dispatchEvent(new CustomEvent('refresh-contents'));

          if (successCount > 0) {
            triggerNotification({
              type: 'success',
              title: 'Paste Completed',
              message: `Pasted ${successCount} folder(s) successfully.`,
            });
          }
          return true;
        } catch (err) {
          triggerNotification({
            type: 'error',
            title: 'Paste Error',
            message: err.message || 'An unexpected error occurred while pasting folders.',
          });
          return false;
        } finally {
          setIsPasting(false);
        }
      }

      setIsPasting(true);

      try {
        const payload = {
          src_drive: srcDrive,
          src_path: srcPath,
          dest_drive: targetDestDrive,
          dest_path: targetDestPath,
          type: itemType,
        };

        let res;
        if (isCut) {
          if (itemType === 'picture') {
            res = await movePictureApi(host, port, payload);
          } else if (itemType === 'video') {
            res = await moveVideoApi(host, port, payload);
          } else {
            res = await moveFolderApi(host, port, payload);
          }
        } else {
          if (itemType === 'picture') {
            res = await copyPictureApi(host, port, payload);
          } else if (itemType === 'video') {
            res = await copyVideoApi(host, port, payload);
          } else {
            res = await copyFolderApi(host, port, payload);
          }
        }

        if (!res.ok) {
          if (res.isConflict) {
            // Phát hiện trùng tên: Mở bảng xác nhận ConflictModal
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

        // Đồng bộ tức thì cấu trúc cây thư mục và danh sách nội dung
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
