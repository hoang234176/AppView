import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import useLayout from './useLayout';
import useDownload from './useDownload';
import useStorageDrives from './useStorageDrives';
import useFolderTree from './useFolderTree';
import { createFolderService } from '../services/folderService';
import { resolveCoordinatorHostPort } from '../utils/cookieUtils';
import { validateFileSystemName } from '../utils/mediaUtils';
import { dispatchFolderCreatedEvents } from './useNewFolderModal';
import {
  validateUrlStructure,
  extractFileNameFromUrl,
} from '../utils/downloadUrlUtils';
import { probeDownloadUrlService } from '../services/downloadService';

/**
 * Chèn trực tiếp một node thư mục mới vào đúng vị trí nhánh cha trong cây thư mục
 * Tuân thủ Quy tắc 16 (Pure Function, Extensibility & Single Responsibility)
 * @param {Array} nodes Cây thư mục hiện tại
 * @param {Array<string>} pathSegments Danh sách phân đoạn đường dẫn cha đang chọn
 * @param {string} newName Tên thư mục mới
 * @returns {Array} Cây thư mục mới với node đã được chèn
 */
export function insertFolderNode(nodes, pathSegments, newName) {
  if (!Array.isArray(nodes)) return [];
  const trimmedName = String(newName || '').trim();
  if (!trimmedName) return nodes;

  // Trường hợp tạo ở gốc ổ đĩa (pathSegments rỗng)
  if (!pathSegments || pathSegments.length === 0) {
    const exists = nodes.some((f) => f.name === trimmedName || f.path === trimmedName);
    if (exists) return nodes;
    const newNode = {
      name: trimmedName,
      path: trimmedName,
      children: [],
    };
    return [...nodes, newNode];
  }

  // Trường hợp tạo trong thư mục con: duyệt đệ quy theo các cấp phân đoạn
  const [currentSegment, ...remainingSegments] = pathSegments;

  return nodes.map((node) => {
    if (node.name !== currentSegment && node.path !== currentSegment) {
      return node;
    }

    // Nếu đã tới đúng node cha đích
    if (remainingSegments.length === 0) {
      const currentChildren = Array.isArray(node.children) ? node.children : [];
      const exists = currentChildren.some((c) => c.name === trimmedName || c.path === trimmedName);
      if (exists) return node;

      const parentPath = node.path || node.name;
      const newChildNode = {
        name: trimmedName,
        path: parentPath ? `${parentPath}/${trimmedName}` : trimmedName,
        children: [],
      };
      return {
        ...node,
        children: [...currentChildren, newChildNode],
      };
    }

    // Vẫn còn các cấp con sâu hơn
    return {
      ...node,
      children: insertFolderNode(node.children || [], remainingSegments, trimmedName),
    };
  });
}

/**
 * Phân giải ổ đĩa và danh sách thư mục đang xem từ URL
 * @param {object} location
 * @returns {{ driveId: string, folderSegments: string[] }}
 */
export function resolveCurrentRouteLocation(location) {
  if (!location) return { driveId: '', folderSegments: [] };

  const pathParts = (location.pathname || '').split('/').filter(Boolean);
  let driveId = '';
  if (pathParts.length > 0 && pathParts[0] !== 'settings' && pathParts[0] !== 'downloads') {
    if (pathParts[0] === 'drives' && pathParts.length > 1) {
      driveId = decodeURIComponent(pathParts[1]);
    } else {
      driveId = decodeURIComponent(pathParts[0]);
    }
  }

  if (driveId === 'drive-1') driveId = 'HDD';
  if (driveId === 'drive-2') driveId = 'SSD';

  const queryParams = new URLSearchParams(location.search || '');
  const rawPath = queryParams.get('path') || '';
  const cleanPath = rawPath.trim().replace(/^\/+|\/+$/g, '');
  const folderSegments = cleanPath ? cleanPath.split('/').filter(Boolean) : [];

  return { driveId, folderSegments };
}

/**
 * Custom Hook quản lý toàn bộ giao diện và trạng thái của Modal Thêm Tải Mới
 * Kết nối dữ liệu thực với useStorageDrives và useFolderTree
 * Tuân thủ Quy tắc 8, 10, 14 và 16 trong AGENTS.md
 */
export default function useNewDownloadModal() {
  const location = useLocation();
  const {
    isNewDownloadOpen,
    closeNewDownload,
    hasServerConnection,
    serverConfig,
    triggerNotification,
  } = useLayout();
  const { drives } = useStorageDrives();
  const { confirmDownload } = useDownload();

  const [url, setUrl] = useState('');
  const [hasUrlError, setHasUrlError] = useState(false);
  const [downloadType, setDownloadType] = useState('media'); // 'media' | 'archive'
  const [quality, setQuality] = useState('1080p');
  const [fileName, setFileName] = useState('');
  const [password, setPassword] = useState('');
  const [autoOptimize, setAutoOptimize] = useState(true);
  const [selectedMediaType, setSelectedMediaType] = useState('video'); // 'video' | 'photo'
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [resolvedData, setResolvedData] = useState(null);
  const [step, setStep] = useState(1); // 1: Type Selection | 2: URL & Destination | 3: Confirmation
  const [direction, setDirection] = useState('forward'); // 'forward' | 'backward'

  // Lọc các ổ đĩa khả dụng (đang mount và kết nối server)
  const mountedDrives = useMemo(() => {
    if (!hasServerConnection || !Array.isArray(drives)) return [];
    return drives.filter((d) => {
      return d && d.available !== false && (d.totalBytes > 0 || d.usedPercent > 0);
    });
  }, [hasServerConnection, drives]);

  // Trạng thái chọn ổ đĩa người dùng nhấp chọn
  const [userSelectedDrive, setUserSelectedDrive] = useState('');
  const [selectedPath, setSelectedPath] = useState([]);

  // Phân giải ổ đĩa đang chọn hợp lệ dựa trên danh sách mount thực tế
  const selectedDrive = useMemo(() => {
    if (mountedDrives.length === 0) return '';
    const exists = mountedDrives.some((d) => d.id === userSelectedDrive);
    if (exists) return userSelectedDrive;
    const hdd = mountedDrives.find((d) => d.id?.toUpperCase() === 'HDD');
    return hdd ? hdd.id : mountedDrives[0].id;
  }, [mountedDrives, userSelectedDrive]);

  // Nạp dữ liệu cây thư mục thực tế từ máy chủ cho ổ đĩa đang chọn
  const {
    folders: treeFolders,
    isFetchingTree,
  } = useFolderTree(selectedDrive || 'SSD');

  // Quản lý cấu trúc cây thư mục cục bộ của modal để hỗ trợ cập nhật trực tiếp tại chỗ (Zero-flash)
  const [localTree, setLocalTree] = useState(treeFolders);
  const [prevSource, setPrevSource] = useState({ drive: selectedDrive, folders: treeFolders });

  // Tự động đồng bộ với dữ liệu server khi đổi ổ đĩa hoặc khi server trả về cây mới
  if (prevSource.drive !== selectedDrive || prevSource.folders !== treeFolders) {
    setPrevSource({ drive: selectedDrive, folders: treeFolders });
    setLocalTree(treeFolders);
  }

  const [prevIsOpen, setPrevIsOpen] = useState(isNewDownloadOpen);
  const inputRef = useRef(null);

  // Chuẩn React: Đồng bộ lại trạng thái khi Modal được kích hoạt mở
  if (prevIsOpen !== isNewDownloadOpen) {
    setPrevIsOpen(isNewDownloadOpen);
    if (isNewDownloadOpen) {
      setUrl('');
      setDownloadType('media');
      setQuality('1080p');
      setFileName('');
      setPassword('');
      setAutoOptimize(true);
      setSelectedMediaType('video');
      setStep(1);

      // Tự động trỏ vào ổ đĩa và thư mục hiện tại người dùng đang xem trên giao diện
      const { driveId: routeDrive, folderSegments: routeFolders } = resolveCurrentRouteLocation(location);
      const matchedDrive = mountedDrives.find(
        (d) => d.id?.toUpperCase() === routeDrive?.toUpperCase()
      );

      if (matchedDrive) {
        setUserSelectedDrive(matchedDrive.id);
        setSelectedPath(routeFolders);
      } else {
        setUserSelectedDrive('');
        setSelectedPath([]);
      }
    }
  }

  // Cột Cấp 1 (Root folders từ localTree)
  const level1Folders = useMemo(() => {
    if (!Array.isArray(localTree)) return [];
    return localTree;
  }, [localTree]);

  // Cột Cấp 2: Các thư mục con của thư mục đang chọn ở Cấp 1
  const level2Folders = useMemo(() => {
    const l1Name = selectedPath[0];
    if (!l1Name || !Array.isArray(level1Folders)) return [];
    const found = level1Folders.find((f) => f.name === l1Name || f.path === l1Name);
    return Array.isArray(found?.children) ? found.children : [];
  }, [selectedPath, level1Folders]);

  // Cột Cấp 3: Các thư mục con của thư mục đang chọn ở Cấp 2
  const level3Folders = useMemo(() => {
    const l2Name = selectedPath[1];
    if (!l2Name || !Array.isArray(level2Folders)) return [];
    const found = level2Folders.find((f) => f.name === l2Name || f.path === l2Name);
    return Array.isArray(found?.children) ? found.children : [];
  }, [selectedPath, level2Folders]);

  // Tự động focus ô nhập URL khi chuyển vào Bước 2
  useEffect(() => {
    if (isNewDownloadOpen && step === 2) {
      const timer = setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
        }
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [isNewDownloadOpen, step]);

  const handleSelectType = useCallback((type) => {
    setDownloadType(type);
    setDirection('forward');
    setStep(2);
  }, []);

  const handleUrlChange = useCallback((newUrl) => {
    setUrl(newUrl);
    setHasUrlError(false);

    const extracted = extractFileNameFromUrl(newUrl);
    if (extracted) {
      setFileName(extracted);
    }
  }, []);

  const handleSelectDrive = useCallback((driveId) => {
    setUserSelectedDrive(driveId);
    setSelectedPath([]);
  }, []);

  const handleSelectFolder = useCallback((levelIndex, folderItem) => {
    const folderName =
      typeof folderItem === 'string'
        ? folderItem
        : folderItem?.name || folderItem?.path || '';
    if (!folderName) return;

    setSelectedPath((prev) => [...prev.slice(0, levelIndex), folderName]);
  }, []);

  const handleCreateFolder = useCallback(
    async (folderName) => {
      const { valid, error: validationError, trimmed } = validateFileSystemName(folderName, 'Folder');
      if (!valid) {
        triggerNotification?.({
          type: 'error',
          title: 'Invalid Name',
          message: validationError || 'Invalid folder name',
        });
        return false;
      }

      if (!hasServerConnection) {
        triggerNotification?.({
          type: 'error',
          title: 'Folder Error',
          message: 'Lost connection to server.',
        });
        return false;
      }

      const { host, port } = resolveCoordinatorHostPort(serverConfig);
      if (!host || !port) {
        triggerNotification?.({
          type: 'error',
          title: 'Folder Error',
          message: 'Missing server connection information.',
        });
        return false;
      }

      // Tạo thư mục mới ngay tại vị trí đang chọn trong cây thư mục của modal
      const targetDrive = selectedDrive || 'SSD';
      const targetPath = selectedPath.join('/');

      setIsCreatingFolder(true);
      try {
        const res = await createFolderService(host, port, {
          drive: targetDrive,
          path: targetPath,
          name: trimmed,
        });

        if (!res.ok) {
          const errorMsg = res.error || 'Unable to create folder.';
          triggerNotification?.({
            type: 'error',
            title: 'Folder Error',
            message: errorMsg,
          });
          return false;
        }

        triggerNotification?.({
          type: 'success',
          title: 'Success',
          message: `Folder "${trimmed}" created successfully`,
        });

        // Chèn trực tiếp node mới vào cây thư mục tại frontend (Zero-flash, không fetch lại cả cây)
        setLocalTree((currentTree) => insertFolderNode(currentTree, selectedPath, trimmed));

        // Tự động chọn thư mục mới tạo làm điểm đích tiếp theo
        setSelectedPath((prev) => [...prev, trimmed]);

        // Phát sự kiện cập nhật ngầm cho các view ngoài (ContentView / Sidebar)
        dispatchFolderCreatedEvents();
        return true;
      } catch (err) {
        const errMsg = err.message || 'Connection error while creating folder.';
        triggerNotification?.({
          type: 'error',
          title: 'Folder Error',
          message: errMsg,
        });
        return false;
      } finally {
        setIsCreatingFolder(false);
      }
    },
    [selectedDrive, selectedPath, hasServerConnection, serverConfig, triggerNotification]
  );

  const handleNext = useCallback(async () => {
    if (isResolving) return;

    // Cờ 1: Kiểm tra cấu trúc URL ở Frontend (tự động chuẩn hóa https://)
    const validation = validateUrlStructure(url);
    if (!validation.isValid) {
      setHasUrlError(true);
      inputRef.current?.focus();
      triggerNotification?.({
        type: 'error',
        title: 'Invalid URL',
        message: validation.error || 'Please enter a valid download URL.',
      });
      return;
    }

    setHasUrlError(false);
    const targetUrl = validation.normalizedUrl || url;
    if (targetUrl !== url) {
      setUrl(targetUrl);
    }

    // Cờ 2: Kích hoạt Overlay Loading & kiểm tra Backend
    const { host, port } = resolveCoordinatorHostPort(serverConfig);
    setIsResolving(true);
    try {
      const probeRes = await probeDownloadUrlService(host, port, targetUrl, downloadType);
      if (!probeRes.ok) {
        setHasUrlError(true);
        inputRef.current?.focus();
        throw new Error(probeRes.error || 'Target file does not exist on remote server.');
      }

      setResolvedData(probeRes.data || null);
      if (probeRes.data?.fileName) {
        setFileName(probeRes.data.fileName);
      }

      // Chuyển sang Bước 3 (Confirmation Details) khi hoàn thành kiểm tra
      setDirection('forward');
      setStep(3);
    } catch (err) {
      setHasUrlError(true);
      inputRef.current?.focus();
      triggerNotification?.({
        type: 'error',
        title: 'Link Verification Failed',
        message: err.message || 'Unable to verify download link from server.',
      });
    } finally {
      setIsResolving(false);
    }
  }, [url, isResolving, downloadType, serverConfig, triggerNotification]);

  const handleBack = useCallback(() => {
    setDirection('backward');
    setStep((prev) => Math.max(1, prev - 1));
  }, []);

  const handleClose = useCallback(() => {
    closeNewDownload();
  }, [closeNewDownload]);

  const handleDownload = useCallback(async () => {
    if (resolvedData?.downloadUrl || resolvedData?.ticketId) {
      const destPath = Array.isArray(selectedPath) ? selectedPath.join('/') : String(selectedPath || '');
      await confirmDownload({
        downloadUrl: resolvedData.downloadUrl,
        source: resolvedData.source,
        archiveType: resolvedData.archiveType,
        items: resolvedData.items,
        driveId: selectedDrive,
        destination: destPath,
        fileName,
        password,
        autoOptimize,
      });
    }
    closeNewDownload();
  }, [
    resolvedData,
    selectedDrive,
    selectedPath,
    fileName,
    password,
    autoOptimize,
    confirmDownload,
    closeNewDownload,
  ]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Escape') {
      handleClose();
    }
  }, [handleClose]);

  return {
    isOpen: isNewDownloadOpen,
    step,
    direction,
    downloadType,
    url,
    hasUrlError,
    quality,
    fileName,
    password,
    autoOptimize,
    selectedMediaType,
    hasServerConnection,
    mountedDrives,
    selectedDrive,
    selectedPath,
    level1Folders,
    level2Folders,
    level3Folders,
    isFetchingTree,
    isCreatingFolder,
    isResolving,
    resolvedData,
    inputRef,
    setUrl: handleUrlChange,
    setDownloadType,
    handleSelectType,
    setQuality,
    setFileName,
    setPassword,
    setAutoOptimize,
    setSelectedMediaType,
    handleSelectDrive,
    handleSelectFolder,
    handleCreateFolder,
    handleClose,
    handleNext,
    handleBack,
    handleDownload,
    handleKeyDown,
  };
}
