import { useState, useEffect, useRef, useMemo } from 'react';
import { truncateMiddleToFit } from '../../../../utils/mediaUtils';
import VideoViewerActions from './VideoViewerActions';
import './VideoViewerHeader.css';

/**
 * VideoViewerHeader - Thanh thông tin trên video và cụm nút thao tác ở góc trên bên phải
 * Cấu trúc:
 * - Góc trái: Tên tệp video (chiếm tối đa 35% chiều ngang, rút gọn giữa nếu vượt quá)
 * - Chính giữa: Viên thuốc xanh dương hiển thị [index / total] với animation trượt mượt mà
 * - Góc phải: Cụm 4 nút hành động (Rotate, Delete, Get Info, Close)
 * Tuân thủ Quy tắc 1 (CSS Scope), 14 (100% English UI), 15 (Cursor default), 16 (Component Decomposition)
 * @param {{ item?: object, onClose?: () => void, isVisible?: boolean }} props
 */
function VideoViewerHeader({ item, onClose, isVisible = true, onInteract, isFullscreen = false, onRotate, onShowInfo, onDeleteItem }) {
  const displayName = item?.name || 'Video';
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

  const displayTitle = useMemo(() => {
    const availableTitleWidth = Math.max(80, Math.floor(windowWidth * 0.35) - 16);
    return truncateMiddleToFit(displayName, availableTitleWidth);
  }, [displayName, windowWidth]);

  // Quản lý animation chuyển số cho index
  const prevIndexRef = useRef(currentIndex);
  const [indexAnimClass, setIndexAnimClass] = useState('');

  useEffect(() => {
    if (typeof currentIndex === 'number' && typeof prevIndexRef.current === 'number') {
      if (currentIndex > prevIndexRef.current) {
        setIndexAnimClass('video-viewer-header__pill-num--slide-up');
        const timer = setTimeout(() => setIndexAnimClass(''), 260);
        prevIndexRef.current = currentIndex;
        return () => clearTimeout(timer);
      } else if (currentIndex < prevIndexRef.current) {
        setIndexAnimClass('video-viewer-header__pill-num--slide-down');
        const timer = setTimeout(() => setIndexAnimClass(''), 260);
        prevIndexRef.current = currentIndex;
        return () => clearTimeout(timer);
      }
    }
    prevIndexRef.current = currentIndex;
  }, [currentIndex]);

  // Quản lý animation chuyển số cho total
  const prevTotalRef = useRef(totalCount);
  const [totalAnimClass, setTotalAnimClass] = useState('');

  useEffect(() => {
    if (typeof totalCount === 'number' && typeof prevTotalRef.current === 'number') {
      if (totalCount < prevTotalRef.current) {
        setTotalAnimClass('video-viewer-header__pill-num--slide-down');
        const timer = setTimeout(() => setTotalAnimClass(''), 260);
        prevTotalRef.current = totalCount;
        return () => clearTimeout(timer);
      }
    }
    prevTotalRef.current = totalCount;
  }, [totalCount]);

  return (
    <div
      className={`video-viewer-header ${isVisible ? '' : 'video-viewer-header--hidden'}`.trim()}
      role="toolbar"
      aria-label="Video viewer controls"
      aria-hidden={!isVisible}
      onPointerDown={onInteract}
      onMouseMove={onInteract}
    >
      {/* Góc trái: Tên tệp video (chiếm tối đa 35% chiều ngang) */}
      <div className="video-viewer-header__left">
        <span className="video-viewer-header__title" title={displayName}>
          {displayTitle}
        </span>
      </div>

      {/* Chính giữa: Viên thuốc xanh dương hiển thị [index / total] */}
      {hasCounter && (
        <div
          className="video-viewer-header__pill"
          role="status"
          aria-label={`Video ${currentIndex} of ${totalCount}`}
        >
          <span className="video-viewer-header__pill-num-box">
            <span className={`video-viewer-header__pill-num ${indexAnimClass}`.trim()}>
              {currentIndex}
            </span>
          </span>
          <span className="video-viewer-header__pill-slash">/</span>
          <span className="video-viewer-header__pill-num-box">
            <span className={`video-viewer-header__pill-num ${totalAnimClass}`.trim()}>
              {totalCount}
            </span>
          </span>
        </div>
      )}

      {/* Góc phải: Cụm nút thao tác */}
      <VideoViewerActions
        item={item}
        onClose={onClose}
        isFullscreen={isFullscreen}
        onRotate={onRotate}
        onShowInfo={onShowInfo}
        onDeleteItem={onDeleteItem}
      />
    </div>
  );
}

export default VideoViewerHeader;
