import { useState, useEffect, useMemo } from 'react';
import { getPictureUrl } from '../utils/formatters';
import { sanitizeMediaUrl } from '../utils/mediaUtils';

/**
 * Custom Hook tải dữ liệu ảnh gốc qua API với cơ chế giải phóng bộ nhớ RAM
 * @param {object} item - Thông tin tệp ảnh cần tải
 */
export default function useImageLoader(item) {
  const cleanUrl = useMemo(() => {
    const raw = item?.url || getPictureUrl(item) || item?.thumbnail_url;
    return sanitizeMediaUrl(raw);
  }, [item]);

  const [prevUrl, setPrevUrl] = useState(cleanUrl);
  const [imageSrc, setImageSrc] = useState(null);
  const [isLoading, setIsLoading] = useState(() => Boolean(cleanUrl));
  const [error, setError] = useState(() => (cleanUrl ? null : 'No image URL available'));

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
        const response = await fetch(cleanUrl, { signal: controller.signal });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const blob = await response.blob();
        if (!isMounted) return;

        objectUrl = URL.createObjectURL(blob);
        setImageSrc(objectUrl);
      } catch (err) {
        if (!isMounted || err.name === 'AbortError') return;
        setError(err.message || 'Error loading image');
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
  }, [cleanUrl]);

  return {
    imageSrc,
    isLoading,
    error,
  };
}
