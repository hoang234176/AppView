import { useState, useEffect, useRef, useMemo } from 'react';
import { truncateMiddleToFit } from '../../../../utils/mediaUtils';
import ImageViewerActions from './ImageViewerActions';
import './ImageViewerHeader.css';

/**
 * ImageViewerHeader - Thanh thông tin trên ảnh và cụm nút thao tác ở góc trên bên phải
 * Cấu trúc:
 * - Góc trái: Tên tệp ảnh (chiếm tối đa 35% chiều ngang, rút gọn giữa nếu vượt quá)
 * - Chính giữa: Viên thuốc xanh lá hiển thị [index / total] với animation trượt mượt mà
 * - Góc phải: Cụm 4 nút hành động (Rotate, Delete, Get Info, Close)
 * Tuân thủ Quy tắc 1 (CSS Isolation), 14 (100% English UI), 15 (Cursor default), 16 (Component Decomposition)
 * @param {{ item: object, onClose: () => void, isVisible?: boolean, onRotate?: (e: Event) => void, onInteract?: () => void, isFullscreen?: boolean }} props
 */
function ImageViewerHeader({ item, onClose, isVisible = true, onRotate, onShowInfo, onDeleteItem, onInteract, isFullscreen = false }) {
  const displayName = item?.name || 'Image';
  const currentIndex = item?.currentIndex;
  const totalCount = item?.totalCount;
  const hasCounter = Boolean(currentIndex && totalCount);

  const [windowWidth, setWindowWidth] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1200));

  useEffect(() => {
    const handleResize = () => {
      setWindowWidth(window.innerWidth);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Chỉ kích hoạt rút gọn ở giữa khi bề rộng thực tế của tên vượt quá 35% chiều ngang màn hình
  const displayTitle = useMemo(() => {
    const availableTitleWidth = Math.max(80, Math.floor(windowWidth * 0.35) - 16);
    return truncateMiddleToFit(displayName, availableTitleWidth);
  }, [displayName, windowWidth]);

  // Quản lý animation chuyển số cho index (trượt lên khi tăng, trượt xuống khi giảm)
  const prevIndexRef = useRef(currentIndex);
  const [indexAnimClass, setIndexAnimClass] = useState('');

  useEffect(() => {
    if (typeof currentIndex === 'number' && typeof prevIndexRef.current === 'number') {
      if (currentIndex > prevIndexRef.current) {
        setIndexAnimClass('image-viewer-header__pill-num--slide-up');
        const timer = setTimeout(() => setIndexAnimClass(''), 260);
        prevIndexRef.current = currentIndex;
        return () => clearTimeout(timer);
      } else if (currentIndex < prevIndexRef.current) {
        setIndexAnimClass('image-viewer-header__pill-num--slide-down');
        const timer = setTimeout(() => setIndexAnimClass(''), 260);
        prevIndexRef.current = currentIndex;
        return () => clearTimeout(timer);
      }
    }
    prevIndexRef.current = currentIndex;
  }, [currentIndex]);

  // Quản lý animation chuyển số cho total (khi xóa ảnh trượt xuống êm ái)
  const prevTotalRef = useRef(totalCount);
  const [totalAnimClass, setTotalAnimClass] = useState('');

  useEffect(() => {
    if (typeof totalCount === 'number' && typeof prevTotalRef.current === 'number') {
      if (totalCount < prevTotalRef.current) {
        setTotalAnimClass('image-viewer-header__pill-num--slide-down');
        const timer = setTimeout(() => setTotalAnimClass(''), 260);
        prevTotalRef.current = totalCount;
        return () => clearTimeout(timer);
      }
    }
    prevTotalRef.current = totalCount;
  }, [totalCount]);

  return (
    <div
      className={`image-viewer-header ${isVisible ? '' : 'image-viewer-header--hidden'}`.trim()}
      role="toolbar"
      aria-label="Image viewer controls"
      aria-hidden={!isVisible}
      onPointerDown={onInteract}
      onMouseMove={onInteract}
    >
      {/* Góc trái: Tên tệp ảnh (chiếm tối đa 35% chiều ngang) */}
      <div className="image-viewer-header__left">
        <span className="image-viewer-header__title" title={displayName}>
          {displayTitle}
        </span>
      </div>

      {/* Chính giữa: Viên thuốc xanh lá hiển thị [index / total] */}
      {hasCounter && (
        <div
          className="image-viewer-header__pill"
          role="status"
          aria-label={`Photo ${currentIndex} of ${totalCount}`}
        >
          <span className="image-viewer-header__pill-num-box">
            <span className={`image-viewer-header__pill-num ${indexAnimClass}`.trim()}>
              {currentIndex}
            </span>
          </span>
          <span className="image-viewer-header__pill-slash">/</span>
          <span className="image-viewer-header__pill-num-box">
            <span className={`image-viewer-header__pill-num ${totalAnimClass}`.trim()}>
              {totalCount}
            </span>
          </span>
        </div>
      )}

      {/* Góc phải: Cụm nút thao tác */}
      <ImageViewerActions
        item={item}
        onClose={onClose}
        onRotate={onRotate}
        onShowInfo={onShowInfo}
        onDeleteItem={onDeleteItem}
        isFullscreen={isFullscreen}
      />
    </div>
  );
}

export default ImageViewerHeader;
