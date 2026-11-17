import { useState, useEffect, useMemo } from 'react';
import useLayout from './useLayout';
import { fetchImageBlobApi } from '../api/api';
import { sanitizeMediaUrl } from '../utils/mediaUtils';

// Tái xuất (re-export) để đảm bảo 100% tương thích ngược với các component đang import
export { fetchImageBlobApi as fetchImageBlob };

/**
 * Custom Hook tải dữ liệu ảnh gốc qua API với cơ chế giải phóng bộ nhớ RAM
 * Tuân thủ Quy tắc 8 (try-catch-finally), 9 (Notification on error), 10 (Logic Isolation) và 16
 * @param {object} item - Thông tin tệp ảnh cần tải
 */
export default function useImageLoader(item) {
  const { triggerNotification } = useLayout();
  const cleanUrl = useMemo(() => {
    return sanitizeMediaUrl(item?.url || item?.thumbnail_url);
  }, [item?.url, item?.thumbnail_url]);

  const [prevUrl, setPrevUrl] = useState(cleanUrl);
  const [imageSrc, setImageSrc] = useState(null);
  const [isLoading, setIsLoading] = useState(() => Boolean(cleanUrl));
  const [error, setError] = useState(() => (cleanUrl ? null : 'No image URL available'));

  // Đồng bộ trạng thái ngay trong quá trình render khi URL ảnh thay đổi (chuẩn React 19 Anti-cascading)
  if (cleanUrl !== prevUrl) {
    setPrevUrl(cleanUrl);
    setIsLoading(Boolean(cleanUrl));
    setImageSrc(null);
    setError(cleanUrl ? null : 'No image URL available');
  }

  useEffect(() => {
    if (!cleanUrl) return;

    let isMounted = true;
    let objectUrl = null;
    const controller = new AbortController();

    async function loadImage() {
      try {
        // Tải Blob nhị phân qua API mạng
        const blob = await fetchImageBlobApi(cleanUrl, controller.signal);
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
        // Chỉ tắt loading sau khi quá trình tải kết thúc (thành công hoặc có lỗi)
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
  }, [cleanUrl, triggerNotification]);

  return {
    imageSrc,
    isLoading,
    error,
  };
}
