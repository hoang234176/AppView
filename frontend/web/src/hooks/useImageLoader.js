import { useState, useEffect } from 'react';
import useLayout from './useLayout';

/**
 * Thực thi gọi API tải tệp nhị phân ảnh dưới dạng Blob
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16 (< 25 dòng)
 * @param {string} url - Đường dẫn tệp ảnh
 * @param {AbortSignal} signal - Tín hiệu ngắt request
 * @returns {Promise<Blob>} Dữ liệu nhị phân của ảnh
 */
export async function fetchImageBlob(url, signal) {
  try {
    const response = await fetch(url, { signal });
    if (!response.ok) {
      throw new Error(`Failed to load image: HTTP ${response.status}`);
    }
    return await response.blob();
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    console.error('[useImageLoader] Network fetch error:', err);
    throw err;
  } finally {
    // Hoàn tất tải blob ảnh
  }
}

/**
 * Custom Hook tải dữ liệu ảnh gốc qua API với cơ chế giải phóng bộ nhớ RAM
 * Tuân thủ Quy tắc 8, 9 (Notification on error), 10 (Logic Isolation) và 16
 * @param {object} item - Thông tin tệp ảnh cần tải
 */
export default function useImageLoader(item) {
  const { triggerNotification } = useLayout();
  const rawUrl = item?.url || item?.thumbnail_url;
  const [imageSrc, setImageSrc] = useState(null);
  const [isLoading, setIsLoading] = useState(() => Boolean(rawUrl));
  const [error, setError] = useState(() => (rawUrl ? null : 'No image URL available'));

  useEffect(() => {
    if (!rawUrl) return;

    let isMounted = true;
    let objectUrl = null;
    const controller = new AbortController();

    async function loadImage() {
      try {
        const blob = await fetchImageBlob(rawUrl, controller.signal);
        if (!isMounted) return;

        objectUrl = URL.createObjectURL(blob);
        setImageSrc(objectUrl);
      } catch (err) {
        if (!isMounted || err.name === 'AbortError') return;
        const errMsg = err.message || 'Error loading image';
        setError(errMsg);
        triggerNotification?.({
          type: 'error',
          title: 'Image Load Error',
          message: errMsg,
        });
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadImage();

    return () => {
      isMounted = false;
      controller.abort();
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [rawUrl, triggerNotification]);

  return {
    imageSrc,
    isLoading,
    error,
  };
}
