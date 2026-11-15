import { useEffect } from 'react';
import Loading from '../../../common/Loading/Loading';
import useImageLoader from '../../../../hooks/useImageLoader';
import ImageViewerHeader from './ImageViewerHeader';
import './ImageViewerLayout.css';

/**
 * ImageViewerLayout - Khung hiển thị toàn màn hình cho Tệp Hình ảnh
 * Trạng thái: Nền xanh lá, hiển thị Loading component khi tải ảnh gốc qua API
 * Khi có dữ liệu, hiển thị ảnh thuần túy nguyên bản, không dùng hiệu ứng CSS/vẽ canvas
 * Chỉ sử dụng phím Esc để đóng
 * Tuân thủ Quy tắc 1 (CSS Scope Isolation), 8, 9, 10, 15, 16
 */
function ImageViewerLayout({ item, onClose }) {
  const { imageSrc, isLoading, error } = useImageLoader(item);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [onClose]);

  return (
    <div
      className="image-viewer-layout"
      role="dialog"
      aria-modal="true"
      aria-label={`Image Viewer - ${item?.name || ''}`}
    >
      <ImageViewerHeader item={item} onClose={onClose} />

      {isLoading && (
        <Loading text="" size="lg" className="image-viewer-layout__loading" />
      )}

      {error && !isLoading && (
        <div className="image-viewer-layout__error">
          {error}
        </div>
      )}

      {imageSrc && !isLoading && !error && (
        <img
          src={imageSrc}
          alt={item?.name || 'Image'}
          className="image-viewer-layout__img"
          draggable={false}
        />
      )}
    </div>
  );
}

export default ImageViewerLayout;
