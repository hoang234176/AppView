import { useState, useEffect, useCallback, useMemo } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import useLayout from './useLayout';
import { getFolderStatsApi } from '../api/apiCoordinator';
import { formatStorageBytes } from './useStorageDrives';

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
 * Custom Hook quản lý dữ liệu và trạng thái của GetInfoModal
 * Hỗ trợ đồng bộ chi tiết cho cả Folder, Picture và Video
 * Tuân thủ Quy tắc 8 (try-catch-finally), 10 (Logic in hooks), 14 (100% English)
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

  // Nạp thông tin chi tiết mục tiêu khi mở Modal
  useEffect(() => {
    if (!isGetInfoOpen) {
      setInfoData(INITIAL_INFO_DATA);
      return;
    }

    let isMounted = true;
    let preloadingImg = null;
    let preloadingVid = null;
    const host = serverConfig?.coordinator?.host;
    const port = serverConfig?.coordinator?.port;

    const itemName = targetInfo.name;
    const driveName = targetInfo.drive;
    const pathName = targetInfo.path;
    const cleanPath = String(pathName || '')
      .split('/')
      .map((part) => part.trim())
      .filter(Boolean)
      .join('/');
    const displayWhere = cleanPath ? `${driveName}/${cleanPath}` : driveName;

    async function fetchInfo() {
      setIsLoading(true);
      try {
        const isFolder = targetInfo.type === 'folder';
        const MIN_LOADING_TIME_MS = 150;

        if (!isFolder) {
          // File (picture hoặc video): Sử dụng các thuộc tính có sẵn của file
          const totalBytes = Number(targetInfo.size) || 0;
          let w = Number(targetInfo.width) || 0;
          let h = Number(targetInfo.height) || 0;
          let durationStr = '';

          // Trích xuất kích thước ảnh nếu thiếu width/height
          if (targetInfo.type === 'picture' && (!w || !h) && (targetInfo.url || targetInfo.thumbnail_url)) {
            try {
              await new Promise((resolve) => {
                preloadingImg = new Image();
                const timer = setTimeout(resolve, 1500);
                preloadingImg.onload = () => {
                  clearTimeout(timer);
                  w = preloadingImg?.naturalWidth || w;
                  h = preloadingImg?.naturalHeight || h;
                  resolve();
                };
                preloadingImg.onerror = () => {
                  clearTimeout(timer);
                  resolve();
                };
                preloadingImg.src = targetInfo.url || targetInfo.thumbnail_url;
              });
            } catch {
              // Ignore image metadata load error
            }
          } else if (targetInfo.type === 'video' && targetInfo.url) {
            try {
              await new Promise((resolve) => {
                preloadingVid = document.createElement('video');
                preloadingVid.preload = 'metadata';
                const timer = setTimeout(resolve, 2000);
                preloadingVid.onloadedmetadata = () => {
                  clearTimeout(timer);
                  if (!w || !h) {
                    w = preloadingVid?.videoWidth || w;
                    h = preloadingVid?.videoHeight || h;
                  }
                  if (preloadingVid?.duration && !isNaN(preloadingVid.duration)) {
                    durationStr = formatDuration(preloadingVid.duration);
                  }
                  resolve();
                };
                preloadingVid.onerror = () => {
                  clearTimeout(timer);
                  resolve();
                };
                preloadingVid.src = targetInfo.url;
              });
            } catch {
              // Ignore video metadata load error
            }
          }

          // Chờ loading tối thiểu để chuyển cảnh mượt
          await new Promise((resolve) => setTimeout(resolve, MIN_LOADING_TIME_MS));

          if (!isMounted) return;

          const kind = resolveMediaKind(targetInfo.type, itemName, targetInfo.extension);
          const dimensions = (w > 0 && h > 0)
            ? `${w} × ${h}`
            : (targetInfo.resolution ? String(targetInfo.resolution).replace('x', ' × ') : '');
          const modFormatted = formatModifiedDate(targetInfo.mod_time);

          setInfoData({
            name: itemName,
            path: pathName,
            drive: driveName,
            type: targetInfo.type,
            thumbnailUrl: targetInfo.thumbnail_url || targetInfo.url || '',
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
          });
          return;
        }

        // Trường hợp là Thư mục (Folder)
        if (!host || !port) {
          if (isMounted) {
            setInfoData({
              name: itemName,
              path: pathName,
              drive: driveName,
              type: 'folder',
              thumbnailUrl: '',
              kind: 'Folder',
              isFolder: true,
              sizeFormatted: '0 B',
              sizeBytes: '0 bytes',
              dimensions: '',
              duration: '',
              containsSummary: 'Zero items',
              containsDetail: 'Zero items',
              containsText: 'Zero items',
              whereText: displayWhere,
              modifiedText: '—',
            });
          }
          return;
        }

        // Gọi API thống kê thư mục từ Coordinator (Storage worker xử lý)
        const [statsRes] = await Promise.all([
          getFolderStatsApi(host, port, { drive: driveName, path: pathName }),
          new Promise((resolve) => setTimeout(resolve, MIN_LOADING_TIME_MS)),
        ]);

        if (!isMounted) return;

        let totalBytes = 0;
        let directFolders = 0;
        let directPictures = 0;
        let directVideos = 0;
        let directTotal = 0;
        let latestModTime = null;

        if (statsRes && statsRes.ok && statsRes.data) {
          const data = statsRes.data;
          totalBytes = data.total_size || 0;
          directFolders = data.direct_folders || 0;
          directPictures = data.direct_pictures || 0;
          directVideos = data.direct_videos || 0;
          directTotal = data.direct_total ?? (directFolders + directPictures + directVideos);
          if (data.latest_mod) {
            latestModTime = data.latest_mod;
          }
        }

        const modFormatted = formatModifiedDate(latestModTime);

        // Chuỗi hiển thị thành phần trực tiếp bên trong (Contains - 100% English)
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

        setInfoData({
          name: itemName,
          path: pathName,
          drive: driveName,
          type: 'folder',
          thumbnailUrl: '',
          kind: 'Folder',
          isFolder: true,
          sizeFormatted: formatStorageBytes(totalBytes),
          sizeBytes: `${totalBytes.toLocaleString()} bytes`,
          dimensions: '',
          duration: '',
          containsSummary: summaryStr,
          containsDetail: detailStr,
          containsText: summaryStr,
          whereText: displayWhere,
          modifiedText: modFormatted,
        });
      } catch {
        if (isMounted) {
          setInfoData({
            name: itemName,
            path: pathName,
            drive: driveName,
            type: targetInfo.type || 'folder',
            thumbnailUrl: targetInfo.thumbnail_url || targetInfo.url || '',
            kind: targetInfo.type === 'folder' ? 'Folder' : resolveMediaKind(targetInfo.type, itemName, targetInfo.extension),
            isFolder: targetInfo.type === 'folder',
            sizeFormatted: '0 B',
            sizeBytes: '0 bytes',
            dimensions: '',
            duration: '',
            containsSummary: 'Zero items',
            containsDetail: 'Zero items',
            containsText: 'Zero items',
            whereText: displayWhere,
            modifiedText: '—',
          });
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
      if (preloadingImg) {
        preloadingImg.onload = null;
        preloadingImg.onerror = null;
        preloadingImg.src = '';
        preloadingImg = null;
      }
      if (preloadingVid) {
        preloadingVid.onloadedmetadata = null;
        preloadingVid.onerror = null;
        preloadingVid.src = '';
        try {
          preloadingVid.load();
        } catch {
          // ignore
        }
        preloadingVid = null;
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
