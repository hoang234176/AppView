import { useState, useCallback, useMemo } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import useLayout from './useLayout';
import { deleteFolderApi, deletePictureApi, deleteVideoApi, deleteBatchApi } from '../api/api';
import { resolveCoordinatorHostPort } from '../utils/cookieUtils';

/**
 * Phân giải API xóa và nhãn hiển thị tương ứng theo loại mục tiêu
 * @param {string} type - 'folder' | 'picture' | 'video' | 'batch'
 * @returns {{ typeLabel: string, deleteFn: Function }}
 */
export function resolveDeleteItemConfig(type) {
  if (type === 'picture') {
    return { typeLabel: 'Picture', deleteFn: deletePictureApi };
  }
  if (type === 'video') {
    return { typeLabel: 'Video', deleteFn: deleteVideoApi };
  }
  if (type === 'batch') {
    return { typeLabel: 'Items', deleteFn: deleteBatchApi };
  }
  return { typeLabel: 'Folder', deleteFn: deleteFolderApi };
}

/**
 * Chuẩn hóa thông tin mục tiêu xóa (hỗ trợ cả xóa đơn mục lẫn xóa hàng loạt)
 * Tuân thủ Quy tắc 16 (Formatting Helper)
 */
export function resolveDeleteTargetInfo({ deleteTarget, driveId, locationPath }) {
  let drive = deleteTarget?.drive || driveId || '';
  if (!drive) {
    const pathParts = String(locationPath || '').split('/').filter(Boolean);
    if (pathParts.length > 0 && pathParts[0] !== 'settings') {
      if (pathParts[0] === 'drives' && pathParts.length > 1) {
        drive = decodeURIComponent(pathParts[1]);
      } else {
        drive = decodeURIComponent(pathParts[0]);
      }
    }
  }
  if (drive === 'drive-1' || !drive) drive = 'HDD';
  if (drive === 'drive-2') drive = 'SSD';

  const isBatch = Boolean(deleteTarget?.items && Array.isArray(deleteTarget.items)) || Array.isArray(deleteTarget);

  if (isBatch) {
    const rawItems = Array.isArray(deleteTarget) ? deleteTarget : deleteTarget.items;
    const items = (rawItems || [])
      .map((it) => {
        const cleanPath = String(it.path || it.srcPath || '').trim().replace(/^\/+|\/+$/g, '');
        const itemName = it.name || (cleanPath ? cleanPath.split('/').pop() : '');
        const itemType = it.type || 'folder';
        return {
          path: cleanPath,
          name: itemName,
          type: itemType,
          drive: it.drive || drive,
        };
      })
      .filter((it) => it.path && it.path !== '/' && it.path !== '.');

    const count = items.length;
    const label = count === 1 ? (items[0].name || '1 item') : `${count} items`;

    return {
      isBatch: true,
      count,
      items,
      drive,
      path: '',
      name: label,
      type: 'batch',
    };
  }

  const rawPath = String(deleteTarget?.path || '').trim();
  const cleanPath = rawPath.replace(/^\/+|\/+$/g, '');
  const name = deleteTarget?.name || (cleanPath ? cleanPath.split('/').pop() : drive);
  const type = deleteTarget?.type || 'folder';

  return {
    isBatch: false,
    count: 1,
    items: [{ path: cleanPath, name, type, drive }],
    drive,
    path: cleanPath,
    name,
    type,
  };
}

/**
 * Kiểm tra tính hợp lệ của mục tiêu cần xóa (không cho phép xóa thư mục gốc)
 * Tuân thủ Quy tắc 16 (Validation Helper)
 */
export function validateDeleteTarget(targetInfo) {
  if (targetInfo.isBatch) {
    if (!targetInfo.items || targetInfo.items.length === 0) {
      return {
        valid: false,
        error: 'No valid items selected for deletion.',
      };
    }
    const hasRoot = targetInfo.items.some((it) => !it.path || it.path === '/' || it.path === '.');
    if (hasRoot) {
      return {
        valid: false,
        error: 'Cannot delete root drive folder in batch items.',
      };
    }
    return { valid: true };
  }

  const { path, type } = targetInfo || {};
  const { typeLabel } = resolveDeleteItemConfig(type);
  if (!path || path === '/' || path === '.') {
    return {
      valid: false,
      error: `Cannot delete root drive ${typeLabel.toLowerCase()}.`,
    };
  }
  return { valid: true };
}

/**
 * Thực hiện gọi API xóa đơn mục hoặc xóa hàng loạt
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16 (Execution Helper)
 */
export async function executeDeleteRequest({ host, port, targetInfo }) {
  try {
    if (targetInfo.isBatch) {
      const payload = {
        drive: targetInfo.drive,
        items: targetInfo.items.map((it) => ({
          path: it.path,
          type: it.type,
        })),
      };
      return await deleteBatchApi(host, port, payload);
    }

    const { deleteFn } = resolveDeleteItemConfig(targetInfo.type);
    return await deleteFn(host, port, {
      drive: targetInfo.drive,
      path: targetInfo.path,
    });
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error executing delete request.',
    };
  } finally {
    // Hoàn tất chu kỳ gọi API xóa
  }
}

/**
 * Phát các sự kiện giao diện và tính toán điều hướng Finder khi xóa thành công
 * Tuân thủ Quy tắc 16 (Dispatching Helper)
 */
export function dispatchDeleteSuccessEvents({ targetInfo, location, navigate }) {
  if (targetInfo.isBatch) {
    window.dispatchEvent(
      new CustomEvent('items-deleted', {
        detail: {
          drive: targetInfo.drive,
          items: targetInfo.items,
          count: targetInfo.count,
        },
      })
    );
    window.dispatchEvent(new CustomEvent('refresh-tree'));
    window.dispatchEvent(new CustomEvent('refresh-contents'));

    const currentSearchParams = new URLSearchParams(location.search);
    const currentNavPath = (currentSearchParams.get('path') || '').replace(/^\/+|\/+$/g, '');

    const deletedCurrent = targetInfo.items.some(
      (it) => it.type === 'folder' && (currentNavPath === it.path || currentNavPath.startsWith(`${it.path}/`))
    );

    if (deletedCurrent) {
      navigate(`/drives/${encodeURIComponent(targetInfo.drive)}`, { replace: true });
    }
    return;
  }

  const { drive, path, name, type } = targetInfo;
  if (type === 'folder') {
    window.dispatchEvent(
      new CustomEvent('folder-deleted', {
        detail: { drive, path, name },
      })
    );
    window.dispatchEvent(new CustomEvent('refresh-tree'));

    const currentSearchParams = new URLSearchParams(location.search);
    const currentNavPath = (currentSearchParams.get('path') || '').replace(/^\/+|\/+$/g, '');

    if (currentNavPath === path || currentNavPath.startsWith(`${path}/`)) {
      const parentPath = path.includes('/')
        ? path.slice(0, path.lastIndexOf('/'))
        : '';
      const targetUrl = parentPath
        ? `/drives/${encodeURIComponent(drive)}?path=${encodeURIComponent(parentPath)}`
        : `/drives/${encodeURIComponent(drive)}`;
      navigate(targetUrl, { replace: true });
    }
  } else {
    window.dispatchEvent(
      new CustomEvent('items-deleted', {
        detail: { drive, path, name, type },
      })
    );
  }

  window.dispatchEvent(new CustomEvent('refresh-contents'));
}

/**
 * Custom Hook quản lý dữ liệu, trạng thái và nghiệp vụ của DeleteFolderModal (Folder, Picture, Video, Batch)
 * Tuân thủ Quy tắc 8, 9, 10, 14, 15 và 16 của frontend/web/AGENTS.md
 */
export default function useDeleteFolderModal() {
  const location = useLocation();
  const navigate = useNavigate();
  const { driveId } = useParams();

  const {
    isDeleteFolderOpen,
    closeDeleteFolder,
    deleteTarget,
    serverConfig,
    hasServerConnection,
    triggerNotification,
  } = useLayout();

  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState('');
  const [prevIsOpen, setPrevIsOpen] = useState(isDeleteFolderOpen);

  // Đặt lại lỗi và trạng thái loading khi mở lại Modal
  if (prevIsOpen !== isDeleteFolderOpen) {
    setPrevIsOpen(isDeleteFolderOpen);
    if (isDeleteFolderOpen) {
      setError('');
      setIsDeleting(false);
    }
  }

  // Xác định thông tin mục tiêu cần xóa (đơn mục hoặc hàng loạt)
  const targetInfo = useMemo(() => {
    return resolveDeleteTargetInfo({
      deleteTarget,
      driveId,
      locationPath: location.pathname,
    });
  }, [deleteTarget, driveId, location.pathname]);

  const handleClose = useCallback(() => {
    if (isDeleting) return;
    setError('');
    closeDeleteFolder();
  }, [isDeleting, closeDeleteFolder]);

  // Xử lý xác nhận xóa mục (Folder / Picture / Video / Batch Items)
  const handleDelete = useCallback(async () => {
    if (!hasServerConnection) {
      const msg = 'Lost connection to server.';
      setError(msg);
      triggerNotification({
        type: 'error',
        title: 'Delete Failed',
        message: msg,
      });
      return;
    }

    const { host, port } = resolveCoordinatorHostPort(serverConfig);
    if (!host || !port) {
      const msg = 'Missing server connection information.';
      setError(msg);
      triggerNotification({
        type: 'error',
        title: 'Delete Failed',
        message: msg,
      });
      return;
    }

    const { valid, error: validationError } = validateDeleteTarget(targetInfo);
    if (!valid) {
      setError(validationError);
      triggerNotification({
        type: 'error',
        title: 'Delete Failed',
        message: validationError,
      });
      return;
    }

    const { typeLabel } = resolveDeleteItemConfig(targetInfo.type);
    setIsDeleting(true);
    setError('');

    try {
      const res = await executeDeleteRequest({ host, port, targetInfo });

      if (!res.ok) {
        const errorMsg = res.error || `Failed to delete ${typeLabel.toLowerCase()}.`;
        setError(errorMsg);
        triggerNotification({
          type: 'error',
          title: 'Delete Failed',
          message: errorMsg,
        });
        return;
      }

      const successMessage = targetInfo.isBatch
        ? `Successfully deleted ${targetInfo.count} item(s).`
        : `${typeLabel} "${targetInfo.name}" was deleted successfully.`;

      triggerNotification({
        type: 'success',
        title: 'Deleted',
        message: successMessage,
      });

      dispatchDeleteSuccessEvents({ targetInfo, location, navigate });
      closeDeleteFolder();
    } catch (err) {
      const errMsg = err.message || `An unexpected error occurred while deleting ${typeLabel.toLowerCase()}.`;
      setError(errMsg);
      triggerNotification({
        type: 'error',
        title: 'Delete Failed',
        message: errMsg,
      });
    } finally {
      setIsDeleting(false);
    }
  }, [
    hasServerConnection,
    serverConfig,
    targetInfo,
    location,
    navigate,
    triggerNotification,
    closeDeleteFolder,
  ]);

  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleDelete();
      }
    },
    [handleClose, handleDelete]
  );

  const itemTypeLabel = targetInfo.isBatch
    ? `${targetInfo.count} Items`
    : targetInfo.type === 'picture'
      ? 'Picture'
      : targetInfo.type === 'video'
        ? 'Video'
        : 'Folder';

  return {
    isOpen: isDeleteFolderOpen,
    isDeleting,
    error,
    isBatch: targetInfo.isBatch,
    itemCount: targetInfo.count,
    folderName: targetInfo.name,
    folderPath: targetInfo.path,
    folderDrive: targetInfo.drive,
    itemType: targetInfo.type,
    itemTypeLabel,
    handleClose,
    handleDelete,
    handleKeyDown,
  };
}
