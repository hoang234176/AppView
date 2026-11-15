import { useEffect } from 'react';
import './VideoViewerLayout.css';

/**
 * VideoViewerLayout - Khung hiển thị toàn màn hình cho Tệp Video
 * Trạng thái thử nghiệm tầng layout: Div thuần màu Xanh dương (Blue), z-index 2000
 * Chỉ sử dụng phím Esc để đóng (không đóng khi click)
 * Tuân thủ Quy tắc 1 (CSS Scope Isolation), 15, 16
 */
function VideoViewerLayout({ item, onClose }) {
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
      className="video-viewer-layout"
      role="dialog"
      aria-modal="true"
      aria-label={`Video Viewer - ${item?.name || ''}`}
    />
  );
}

export default VideoViewerLayout;
