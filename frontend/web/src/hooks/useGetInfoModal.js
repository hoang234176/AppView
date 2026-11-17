import { useState, useEffect, useCallback, useMemo } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import useLayout from './useLayout';
import { loadFolderStats } from '../services/folderService';
import { formatStorageBytes } from './useStorageDrives';
import { sanitizeMediaUrl } from '../utils/mediaUtils';

/**
 * Xác định Kind ngắn gọn (ví dụ: JPG, PNG, MP4, MOV) theo loại và phần mở rộng
 * @param {string} type - 'folder' | 'picture' | 'video'
 * @param {string} name - Tên file
 * @param {string} extension - Phần mở rộng (jpg, png, mp4, ...)
 * @returns {string}
 */
function resolveMediaKind(type, name, extension) {
  if (type === 'folder') {
    return 'Folder';
  }
  const ext = String(extension || name?.split('.').pop() || '').toUpperCase();
  if (ext === 'JPEG') return 'JPG';
  return ext || (type === 'picture' ? 'JPG' : (type === 'video' ? 'MP4' : 'FILE'));
}

/**
 * Định dạng thời lượng video dạng MM:SS hoặc HH:MM:SS
 * @param {number} seconds
 * @returns {string}
 */
function formatDuration(seconds) {
  if (!seconds || isNaN(seconds) || seconds <= 0) return '';
  const totalSecs = Math.floor(seconds);
  const hrs = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Định dạng ngày sửa đổi chuẩn tiếng Anh hiển thị
 * @param {number|string|Date} timeVal
 * @returns {string}
 */
function formatModifiedDate(timeVal) {
  if (!timeVal) return '—';
  let dateObj;
  if (typeof timeVal === 'number') {
    dateObj = new Date(timeVal < 10000000000 ? timeVal * 1000 : timeVal);
  } else {
    dateObj = new Date(timeVal);
  }
  if (!dateObj || isNaN(dateObj.getTime())) return '—';
  return dateObj.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const INITIAL_INFO_DATA = {
  name: '',
  path: '',
  drive: '',
  type: 'folder',
  thumbnailUrl: '',
  kind: 'Folder',
  isFolder: true,
  previews: [],
  sizeFormatted: '0 B',
  sizeBytes: '0 bytes',
  dimensions: '',
  duration: '',
  containsSummary: 'Zero items',
  containsDetail: 'Zero items',
  containsText: 'Zero items',
  whereText: '',
  modifiedText: '—',
};

/**
 * Khởi tạo dữ liệu cơ bản ban đầu cho infoData ngay lập tức từ targetInfo
 * Đồng bộ chính xác type (folder / picture / video) và thumbnail ngay từ frame đầu tiên
 * @param {object} target
 * @returns {object}
 */
function buildInitialInfoData(target) {
  if (!target) return INITIAL_INFO_DATA;
  const isFolder = target.type === 'folder';
  const cleanPath = String(target.path || '')
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean)
    .join('/');
  const displayWhere = cleanPath ? `${target.drive}/${cleanPath}` : (target.drive || '');
  const totalBytes = Number(target.size) || 0;

  return {
    name: target.name || '',
    path: target.path || '',
    drive: target.drive || '',
    type: target.type || 'folder',
    thumbnailUrl: sanitizeMediaUrl(target.thumbnail_url || target.url || ''),
    kind: resolveMediaKind(target.type, target.name, target.extension),
    isFolder,
    previews: Array.isArray(target.previews) ? target.previews.map((u) => sanitizeMediaUrl(u)) : [],
    sizeFormatted: totalBytes ? formatStorageBytes(totalBytes) : '0 B',
    sizeBytes: totalBytes ? `${totalBytes.toLocaleString()} bytes` : '0 bytes',
    dimensions: (target.width && target.height)
      ? `${target.width} × ${target.height}`
      : (target.resolution ? String(target.resolution).replace('x', ' × ') : ''),
    duration: target.duration ? formatDuration(target.duration) : '',
    containsSummary: isFolder ? 'Zero items' : '',
    containsDetail: isFolder ? 'Zero items' : '',
    containsText: isFolder ? 'Zero items' : '',
    whereText: displayWhere,
    modifiedText: target.mod_time ? formatModifiedDate(target.mod_time) : '—',
  };
}

/**
 * Trích xuất kích thước và thời lượng của tệp Media (ảnh/video) bằng cách preload song song
 * @param {object} targetInfo
 * @param {number} timeoutMs
 * @returns {{ promise: Promise<{ width: number, height: number, durationStr: string }>, cleanup: Function }}
 */
export function preloadMediaMetadata(targetInfo, timeoutMs = 2000) {
  let img = null;
  let vid = null;

  const promise = new Promise((resolve) => {
    let w = Number(targetInfo.width) || 0;
    let h = Number(targetInfo.height) || 0;
    let durationStr = '';

    if (targetInfo.type === 'picture' && (targetInfo.url || targetInfo.thumbnail_url)) {
      img = new Image();
      const timer = setTimeout(() => resolve({ width: w, height: h, durationStr }), timeoutMs);
      img.onload = () => {
        clearTimeout(timer);
        w = img?.naturalWidth || w;
        h = img?.naturalHeight || h;
        resolve({ width: w, height: h, durationStr });
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve({ width: w, height: h, durationStr });
      };
      img.src = targetInfo.url || targetInfo.thumbnail_url;
    } else if (targetInfo.type === 'video' && targetInfo.url) {
      vid = document.createElement('video');
      vid.preload = 'metadata';
      const timer = setTimeout(() => resolve({ width: w, height: h, durationStr }), timeoutMs);
      vid.onloadedmetadata = () => {
        clearTimeout(timer);
        if (!w || !h) {
          w = vid?.videoWidth || w;
          h = vid?.videoHeight || h;
        }
        if (vid?.duration && !isNaN(vid.duration)) {
          durationStr = formatDuration(vid.duration);
        }
        resolve({ width: w, height: h, durationStr });
      };
      vid.onerror = () => {
        clearTimeout(timer);
        resolve({ width: w, height: h, durationStr });
      };
      vid.src = targetInfo.url;
    } else {
      resolve({ width: w, height: h, durationStr });
    }
  });

  const cleanup = () => {
    if (img) {
      img.onload = null;
      img.onerror = null;
      img.src = '';
      img = null;
    }
    if (vid) {
      vid.onloadedmetadata = null;
      vid.onerror = null;
      vid.src = '';
      try {
        vid.load();
      } catch {
        // ignore load abort
      }
      vid = null;
    }
  };

  return { promise, cleanup };
}

/**
 * Chuẩn hóa chuỗi hiển thị thành phần bên trong thư mục chuẩn tiếng Anh 100%
 * @param {object} params
 * @param {number} params.directFolders
 * @param {number} params.directPictures
 * @param {number} params.directVideos
 * @param {number} params.directTotal
 * @returns {{ containsSummary: string, containsDetail: string }}
 */
export function formatFolderContainsSummary({ directFolders = 0, directPictures = 0, directVideos = 0, directTotal = 0 }) {
  const parts = [];
  if (directFolders > 0) parts.push(`${directFolders} ${directFolders === 1 ? 'folder' : 'folders'}`);
  if (directPictures > 0) parts.push(`${directPictures} ${directPictures === 1 ? 'photo' : 'photos'}`);
  if (directVideos > 0) parts.push(`${directVideos} ${directVideos === 1 ? 'video' : 'videos'}`);

  const summaryStr = directTotal === 0
    ? 'Zero items'
    : `${directTotal} ${directTotal === 1 ? 'item' : 'items'}`;
  const detailStr = parts.length > 0
    ? parts.join(', ')
    : summaryStr;

  return { containsSummary: summaryStr, containsDetail: detailStr };
}

/**
 * Xây dựng payload dữ liệu hoàn chỉnh cho File Media (Picture / Video)
 * @param {object} targetInfo
 * @param {object} meta
 * @returns {object}
 */
export function buildMediaItemInfoData(targetInfo, { width = 0, height = 0, durationStr = '', displayWhere = '' }) {
  const totalBytes = Number(targetInfo.size) || 0;
  const kind = resolveMediaKind(targetInfo.type, targetInfo.name, targetInfo.extension);
  const dimensions = (width > 0 && height > 0)
    ? `${width} × ${height}`
    : (targetInfo.resolution ? String(targetInfo.resolution).replace('x', ' × ') : '');
  const modFormatted = formatModifiedDate(targetInfo.mod_time);

  return {
    name: targetInfo.name,
    path: targetInfo.path,
    drive: targetInfo.drive,
    type: targetInfo.type,
    thumbnailUrl: sanitizeMediaUrl(targetInfo.thumbnail_url || targetInfo.url || ''),
    kind,
    isFolder: false,
    sizeFormatted: formatStorageBytes(totalBytes),
    sizeBytes: `${totalBytes.toLocaleString()} bytes`,
    dimensions,
    duration: durationStr,
    containsSummary: '',
    containsDetail: '',
    containsText: '',
    whereText: displayWhere,
    modifiedText: modFormatted,
  };
}

/**
 * Xây dựng payload dữ liệu hoàn chỉnh cho Thư mục (Folder)
 * @param {object} targetInfo
 * @param {object|null} statsData
 * @param {string} displayWhere
 * @returns {object}
 */
export function buildFolderItemInfoData(targetInfo, statsData, displayWhere) {
  const totalBytes = statsData?.total_size || 0;
  const directFolders = statsData?.direct_folders || 0;
  const directPictures = statsData?.direct_pictures || 0;
  const directVideos = statsData?.direct_videos || 0;
  const directTotal = statsData?.direct_total ?? (directFolders + directPictures + directVideos);
  const latestModTime = statsData?.latest_mod || null;

  const modFormatted = formatModifiedDate(latestModTime);
  const { containsSummary, containsDetail } = formatFolderContainsSummary({
    directFolders,
    directPictures,
    directVideos,
    directTotal,
  });

  return {
    name: targetInfo.name,
    path: targetInfo.path,
    drive: targetInfo.drive,
    type: 'folder',
    thumbnailUrl: '',
    kind: 'Folder',
    isFolder: true,
    previews: Array.isArray(targetInfo.previews) ? targetInfo.previews.map((u) => sanitizeMediaUrl(u)) : [],
    sizeFormatted: formatStorageBytes(totalBytes),
    sizeBytes: `${totalBytes.toLocaleString()} bytes`,
    dimensions: '',
    duration: '',
    containsSummary,
    containsDetail,
    containsText: containsSummary,
    whereText: displayWhere,
    modifiedText: modFormatted,
  };
}

/**
 * Custom Hook quản lý dữ liệu và trạng thái của GetInfoModal
 * Hỗ trợ đồng bộ chi tiết cho cả Folder, Picture và Video
 * Tuân thủ Quy tắc 8, 10, 14 và 16 của frontend/web/AGENTS.md
 */
export default function useGetInfoModal() {
  const {
    isGetInfoOpen,
    getInfoTarget,
    closeGetInfo,
    serverConfig,
  } = useLayout();

  const location = useLocation();
  const { driveId } = useParams();

  const [isLoading, setIsLoading] = useState(false);
  const [showBytes, setShowBytes] = useState(false);
  const [showDetailContains, setShowDetailContains] = useState(false);
  const [infoData, setInfoData] = useState(INITIAL_INFO_DATA);
  const [prevTargetInfo, setPrevTargetInfo] = useState(null);

  // Xác định Drive, Path và Target mục tiêu
  const targetInfo = useMemo(() => {
    if (getInfoTarget) {
      const drive = getInfoTarget.drive || driveId || 'SSD';
      const path = String(getInfoTarget.path || '').trim();
      const name = getInfoTarget.name || (path ? path.split('/').filter(Boolean).pop() : drive);
      const type = getInfoTarget.type || 'folder';
      return {
        ...getInfoTarget,
        drive,
        path,
        name,
        type,
      };
    }

    // Nếu không truyền target, lấy thư mục hiện tại đang mở trên màn hình
    const queryParams = new URLSearchParams(location.search);
    const path = queryParams.get('path') || '';
    const drive = driveId || 'SSD';
    const name = path ? path.split('/').filter(Boolean).pop() : drive;
    return { drive, path, name, type: 'folder' };
  }, [getInfoTarget, driveId, location.search]);

  // Đồng bộ trạng thái khi mở modal để ngay lập tức hiển thị loading và dữ liệu ban đầu
  if (isGetInfoOpen && prevTargetInfo !== targetInfo) {
    setPrevTargetInfo(targetInfo);
    setIsLoading(true);
    setInfoData(buildInitialInfoData(targetInfo));
  } else if (!isGetInfoOpen && prevTargetInfo !== null) {
    setPrevTargetInfo(null);
    setIsLoading(false);
    setInfoData(INITIAL_INFO_DATA);
  }

  // Nạp thông tin chi tiết mục tiêu khi mở Modal
  useEffect(() => {
    if (!isGetInfoOpen) {
      return;
    }

    let isMounted = true;
    let mediaCleanup = null;
    const host = serverConfig?.coordinator?.host;
    const port = serverConfig?.coordinator?.port;

    const pathName = targetInfo.path;
    const cleanPath = String(pathName || '')
      .split('/')
      .map((part) => part.trim())
      .filter(Boolean)
      .join('/');
    const displayWhere = cleanPath ? `${targetInfo.drive}/${cleanPath}` : targetInfo.drive;

    async function fetchInfo() {
      setIsLoading(true);
      const MIN_LOADING_TIME_MS = 200;
      const minWaitPromise = new Promise((resolve) => setTimeout(resolve, MIN_LOADING_TIME_MS));

      try {
        if (targetInfo.type !== 'folder') {
          const { promise, cleanup } = preloadMediaMetadata(targetInfo);
          mediaCleanup = cleanup;
          const [{ width, height, durationStr }] = await Promise.all([promise, minWaitPromise]);
          if (!isMounted) return;

          setInfoData(buildMediaItemInfoData(targetInfo, { width, height, durationStr, displayWhere }));
          return;
        }

        if (!host || !port) {
          await minWaitPromise;
          if (isMounted) {
            setInfoData(buildFolderItemInfoData(targetInfo, null, displayWhere));
          }
          return;
        }

        const [statsRes] = await Promise.all([
          loadFolderStats(host, port, { drive: targetInfo.drive, path: targetInfo.path }),
          minWaitPromise,
        ]);
        if (!isMounted) return;

        setInfoData(buildFolderItemInfoData(targetInfo, statsRes?.ok ? statsRes.stats : null, displayWhere));
      } catch {
        if (isMounted) {
          setInfoData(buildInitialInfoData(targetInfo));
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    fetchInfo();

    return () => {
      isMounted = false;
      if (mediaCleanup) {
        mediaCleanup();
        mediaCleanup = null;
      }
    };
  }, [isGetInfoOpen, targetInfo, serverConfig]);

  // Chuyển đổi định dạng kích thước giữa GB/MB và bytes khi click vào Size
  const toggleSizeFormat = useCallback(() => {
    setShowBytes((prev) => !prev);
  }, []);

  // Chuyển đổi định dạng tổng items và chi tiết khi click vào Contains
  const toggleContainsFormat = useCallback(() => {
    setShowDetailContains((prev) => !prev);
  }, []);

  // Xử lý đóng modal và giải phóng toàn bộ dữ liệu bộ nhớ
  const handleClose = useCallback(() => {
    setShowBytes(false);
    setShowDetailContains(false);
    setInfoData(INITIAL_INFO_DATA);
    closeGetInfo();
  }, [closeGetInfo]);

  // Phím tắt bàn phím Escape để đóng modal
  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Escape' || e.key === 'Enter') {
      setShowBytes(false);
      setShowDetailContains(false);
      setInfoData(INITIAL_INFO_DATA);
      closeGetInfo();
    }
  }, [closeGetInfo]);

  return {
    isOpen: isGetInfoOpen,
    isLoading,
    infoData,
    showBytes,
    showDetailContains,
    toggleSizeFormat,
    toggleContainsFormat,
    handleClose,
    handleKeyDown,
  };
}
