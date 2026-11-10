import { useState, useCallback, useMemo } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import useLayout from './useLayout';
import { deleteFolderApi, deletePictureApi, deleteVideoApi } from '../api/apiCoordinator';
import { resolveCoordinatorHostPort } from '../utils/cookieUtils';

/**
 * Phân giải API xóa và nhãn hiển thị tương ứng theo loại mục tiêu
 * @param {string} type - 'folder' | 'picture' | 'video'
 * @returns {{ typeLabel: string, deleteFn: Function }}
 */
export function resolveDeleteItemConfig(type) {
  if (type === 'picture') {
    return { typeLabel: 'Picture', deleteFn: deletePictureApi };
  }
  if (type === 'video') {
    return { typeLabel: 'Video', deleteFn: deleteVideoApi };
  }
  return { typeLabel: 'Folder', deleteFn: deleteFolderApi };
}

/**
 * Kiểm tra tính hợp lệ của mục tiêu cần xóa (không cho phép xóa thư mục gốc)
 * @param {object} targetInfo
 * @returns {{ valid: boolean, error?: string }}
 */
export function validateDeleteTarget(targetInfo) {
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
 * Phát các sự kiện giao diện và tính toán điều hướng Finder khi xóa thành công
 * @param {object} params
 * @param {object} params.targetInfo
 * @param {object} params.location
 * @param {Function} params.navigate
 */
export function dispatchDeleteSuccessEvents({ targetInfo, location, navigate }) {
  const { drive, path, name, type } = targetInfo;

  if (type === 'folder') {
    window.dispatchEvent(
      new CustomEvent('folder-deleted', {
        detail: { drive, path, name },
      })
    );
    window.dispatchEvent(new CustomEvent('refresh-tree'));

    // Kiểm tra nếu người dùng đang đứng ở chính thư mục vừa xóa (hoặc thư mục con bên trong)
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
 * Custom Hook quản lý dữ liệu, trạng thái và nghiệp vụ của DeleteFolderModal (Folder, Picture, Video)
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

  // Xác định thông tin mục tiêu cần xóa
  const targetInfo = useMemo(() => {
    let drive = deleteTarget?.drive || driveId || '';
    if (!drive) {
      const pathParts = location.pathname.split('/').filter(Boolean);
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

    const rawPath = String(deleteTarget?.path || '').trim();
    const cleanPath = rawPath.replace(/^\/+|\/+$/g, '');
    const name = deleteTarget?.name || (cleanPath ? cleanPath.split('/').pop() : drive);
    const type = deleteTarget?.type || 'folder';

    return {
      drive,
      path: cleanPath,
      name,
      type,
    };
  }, [deleteTarget, driveId, location.pathname]);

  const handleClose = useCallback(() => {
    if (isDeleting) return;
    setError('');
    closeDeleteFolder();
  }, [isDeleting, closeDeleteFolder]);

  // Xử lý xác nhận xóa mục (Folder / Picture / Video)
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

    const { typeLabel, deleteFn } = resolveDeleteItemConfig(targetInfo.type);
    setIsDeleting(true);
    setError('');

    try {
      const res = await deleteFn(host, port, {
        drive: targetInfo.drive,
        path: targetInfo.path,
      });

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

      triggerNotification({
        type: 'success',
        title: 'Deleted',
        message: `${typeLabel} "${targetInfo.name}" was deleted successfully.`,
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

  const itemTypeLabel = targetInfo.type === 'picture' ? 'Picture' : targetInfo.type === 'video' ? 'Video' : 'Folder';

  return {
    isOpen: isDeleteFolderOpen,
    isDeleting,
    error,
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
