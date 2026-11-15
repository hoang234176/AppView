import { useState, useEffect, useCallback } from 'react';

/**
 * Tên các sự kiện toàn cục điều khiển Media Viewer
 */
export const MEDIA_VIEWER_EVENTS = {
  OPEN: 'open-media-viewer',
  CLOSE: 'close-media-viewer',
};

/**
 * Phân tích và nhận diện loại tệp media (picture / video)
 * Hỗ trợ mở rộng theo tên đuôi mở rộng khi item.type chưa được gán
 */
export function inferMediaType(item) {
  if (!item) return null;
  const rawType = String(item.type || '').toLowerCase();
  if (rawType === 'picture' || rawType === 'image') return 'picture';
  if (rawType === 'video') return 'video';

  const name = String(item.name || '').toLowerCase();
  if (/\.(jpe?g|png|gif|webp|bmp|svg|avif|heic)$/i.test(name)) {
    return 'picture';
  }
  if (/\.(mp4|mov|webm|mkv|avi|m4v)$/i.test(name)) {
    return 'video';
  }
  return null;
}

/**
 * Phát sự kiện mở Media Viewer từ bất kỳ component nào trong ứng dụng
 * @param {object} item - Mục media cần mở
 * @param {Array<object>} [playlist] - Danh sách các mục trong thư mục hiện tại để tính toán số thứ tự và điều hướng
 */
export function openMediaViewer(item, playlist = []) {
  try {
    if (!item) return;
    window.dispatchEvent(
      new CustomEvent(MEDIA_VIEWER_EVENTS.OPEN, {
        detail: { item, playlist },
      })
    );
  } catch (err) {
    console.error('[useMediaViewer] Error dispatching open event:', err);
  }
}

/**
 * Phát sự kiện đóng Media Viewer
 */
export function closeMediaViewer() {
  try {
    window.dispatchEvent(new CustomEvent(MEDIA_VIEWER_EVENTS.CLOSE));
  } catch (err) {
    console.error('[useMediaViewer] Error dispatching close event:', err);
  }
}

/**
 * Custom Hook quản lý trạng thái hiển thị của Media Viewer
 * Tuân thủ Quy tắc 8 và Quy tắc 16
 */
export default function useMediaViewer() {
  const [activeMedia, setActiveMedia] = useState(null);

  const handleOpen = useCallback((e) => {
    try {
      const item = e?.detail?.item;
      if (!item) return;
      const mediaType = inferMediaType(item);
      if (!mediaType) return;

      const rawPlaylist = Array.isArray(e?.detail?.playlist) ? e.detail.playlist : [];
      // Lọc danh sách cùng loại media (ví dụ chỉ lấy ảnh nếu đang mở ảnh)
      const sameTypePlaylist = rawPlaylist.filter((it) => inferMediaType(it) === mediaType);

      let currentIndex = 1;
      let totalCount = sameTypePlaylist.length;

      if (sameTypePlaylist.length > 0) {
        const itemKey = item.itemKey || item.path || item.name;
        const foundIdx = sameTypePlaylist.findIndex(
          (it) => (it.itemKey || it.path || it.name) === itemKey
        );
        if (foundIdx !== -1) {
          currentIndex = foundIdx + 1;
        } else {
          totalCount = sameTypePlaylist.length + 1;
        }
      } else {
        currentIndex = item.currentIndex || 1;
        totalCount = item.totalCount || 1;
      }

      setActiveMedia({
        ...item,
        resolvedType: mediaType,
        playlist: sameTypePlaylist,
        currentIndex,
        totalCount,
      });
    } catch (err) {
      console.error('[useMediaViewer] Error in handleOpen:', err);
    }
  }, []);

  const handleClose = useCallback(() => {
    setActiveMedia(null);
  }, []);

  useEffect(() => {
    window.addEventListener(MEDIA_VIEWER_EVENTS.OPEN, handleOpen);
    window.addEventListener(MEDIA_VIEWER_EVENTS.CLOSE, handleClose);

    return () => {
      window.removeEventListener(MEDIA_VIEWER_EVENTS.OPEN, handleOpen);
      window.removeEventListener(MEDIA_VIEWER_EVENTS.CLOSE, handleClose);
    };
  }, [handleOpen, handleClose]);

  return {
    isOpen: Boolean(activeMedia),
    activeMedia,
    closeMedia: handleClose,
  };
}
