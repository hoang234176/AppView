import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import useLayout from './useLayout';
import { createFolderApi } from '../api/apiCoordinator';
import { resolveCoordinatorHostPort } from '../utils/cookieUtils';

/**
 * Kiểm tra tính hợp lệ của tên thư mục mới
 * @param {string} name
 * @returns {{ valid: boolean, error?: string, trimmed: string }}
 */
export function validateNewFolderName(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Folder name cannot be empty.', trimmed: '' };
  }
  if (/[\\/:*?"<>|]/.test(trimmed)) {
    return { valid: false, error: 'Folder name cannot contain characters \\ / : * ? " < > |', trimmed };
  }
  return { valid: true, trimmed };
}

/**
 * Phát các sự kiện giao diện khi tạo thư mục thành công
 * @param {object} params
 * @param {object} params.folder
 * @param {string} params.drive
 * @param {string} params.path
 * @param {string} params.trimmedName
 */
export function dispatchFolderCreatedEvents({ folder, drive, path, trimmedName }) {
  window.dispatchEvent(
    new CustomEvent('folder-created-optimistic', {
      detail: {
        folder: folder || {
          name: trimmedName,
          path: path ? `${path.replace(/^\/+|\/+$/g, '')}/${trimmedName}` : trimmedName,
          type: 'folder',
        },
        drive,
        path,
      },
    })
  );
}

/**
 * Custom Hook quản lý toàn bộ nghiệp vụ, trạng thái mở/đóng và tương tác tạo thư mục mới
 * Tuân thủ Quy tắc 8, 9, 10 và 16 của frontend/web/AGENTS.md
 */
export default function useNewFolderModal() {
  const location = useLocation();
  const {
    isNewFolderOpen,
    closeNewFolder,
    serverConfig,
    hasServerConnection,
    triggerNotification,
  } = useLayout();

  const [folderName, setFolderName] = useState('Untitled folder');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [prevIsOpen, setPrevIsOpen] = useState(isNewFolderOpen);
  const inputRef = useRef(null);

  // Chuẩn React: Đồng bộ lại trạng thái khi Modal được kích hoạt mở
  if (prevIsOpen !== isNewFolderOpen) {
    setPrevIsOpen(isNewFolderOpen);
    if (isNewFolderOpen) {
      setFolderName('Untitled folder');
      setError('');
      setIsSubmitting(false);
    }
  }

  // Tự động focus và bôi đen toàn bộ tên gợi ý khi mở Modal
  useEffect(() => {
    if (isNewFolderOpen) {
      const timer = setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.select();
        }
      }, 50);

      return () => clearTimeout(timer);
    }
  }, [isNewFolderOpen]);

  // Phân giải driveId và path từ URL hiện tại
  const { activeDriveId, currentPath, displayLocationPath } = useMemo(() => {
    const pathParts = location.pathname.split('/').filter(Boolean);
    let driveId = 'HDD';
    if (pathParts.length > 0 && pathParts[0] !== 'settings') {
      if (pathParts[0] === 'drives' && pathParts.length > 1) {
        driveId = decodeURIComponent(pathParts[1]);
      } else {
        driveId = decodeURIComponent(pathParts[0]);
      }
    }
    if (driveId === 'drive-1') driveId = 'HDD';
    if (driveId === 'drive-2') driveId = 'SSD';

    const queryParams = new URLSearchParams(location.search);
    const path = queryParams.get('path') || '';

    // Tạo chuỗi hiển thị vị trí chuẩn Finder (vd: HDD > Subfolder)
    const cleanSubPath = path.trim().replace(/^\/+|\/+$/g, '');
    const displayLocationPath = cleanSubPath
      ? `${driveId} > ${cleanSubPath.split('/').join(' > ')}`
      : driveId;

    return { activeDriveId: driveId, currentPath: path, displayLocationPath };
  }, [location.pathname, location.search]);

  const handleClose = useCallback(() => {
    if (isSubmitting) return;
    closeNewFolder();
  }, [isSubmitting, closeNewFolder]);

  const handleCreate = useCallback(async () => {
    const { valid, error: validationError, trimmed } = validateNewFolderName(folderName);
    if (!valid) {
      setError(validationError);
      inputRef.current?.focus();
      return;
    }

    if (!hasServerConnection) {
      setError('Lost connection to server.');
      return;
    }

    const { host, port } = resolveCoordinatorHostPort(serverConfig);
    if (!host || !port) {
      setError('Missing server connection information.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const res = await createFolderApi(host, port, {
        drive: activeDriveId,
        path: currentPath,
        name: trimmed,
      });

      if (!res.ok) {
        const errorMsg = res.error || 'Unable to create folder.';
        setError(errorMsg);
        triggerNotification({
          type: 'error',
          title: 'Folder Error',
          message: errorMsg,
        });
        return;
      }

      triggerNotification({
        type: 'success',
        title: 'Success',
        message: `Folder "${trimmed}" created successfully`,
      });

      dispatchFolderCreatedEvents({
        folder: res.data,
        drive: activeDriveId,
        path: currentPath,
        trimmedName: trimmed,
      });

      closeNewFolder();
    } catch (err) {
      const errMsg = err.message || 'Connection error while creating folder.';
      setError(errMsg);
      triggerNotification({
        type: 'error',
        title: 'Folder Error',
        message: errMsg,
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [
    folderName,
    hasServerConnection,
    serverConfig,
    activeDriveId,
    currentPath,
    triggerNotification,
    closeNewFolder,
  ]);

  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleCreate();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    },
    [handleCreate, handleClose]
  );

  return {
    isOpen: isNewFolderOpen,
    folderName,
    setFolderName,
    error,
    isSubmitting,
    inputRef,
    displayLocationPath,
    handleClose,
    handleCreate,
    handleKeyDown,
  };
}
