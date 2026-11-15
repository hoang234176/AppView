import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import Loading from '../../../common/Loading/Loading';
import useImageLoader from '../../../../hooks/useImageLoader';
import usePhotoZoom from '../../../../hooks/usePhotoZoom';
import useLayout from '../../../../hooks/useLayout';
import { subscribeFilesystemEvents } from '../../../../services/eventsService';
import { isDeletedItemMatch, calculateRotatedFitScale } from '../../../../utils/mediaUtils';
import { isFullscreen as checkIsFullscreen, togglePhotoFullscreen, exitElementFullscreen } from '../../../../utils/fullscreenUtils';
import ImageViewerHeader from './ImageViewerHeader';
import ImageViewerFullscreenButton from './ImageViewerFullscreenButton';
import ChevronLeft from '../../../../assets/icons/ChevronLeft';
import ChevronRight from '../../../../assets/icons/ChevronRight';
import './ImageViewerLayout.css';

/**
 * ImageViewerLayout - Khung hiển thị toàn màn hình cho Tệp Hình ảnh
 * Trạng thái: Nền tối, hiển thị Loading component khi tải ảnh gốc qua API
 * Khi có dữ liệu, hiển thị ảnh thuần túy nguyên bản, không dùng hiệu ứng CSS/vẽ canvas
 * Hỗ trợ phím tắt Esc để đóng/thoát fullscreen, phím F để bật/tắt toàn màn hình
 * Hỗ trợ nhấp đúp (Double click) để phóng to 200% và khôi phục 100%
 * Tuân thủ Quy tắc 1 (CSS Scope Isolation), 8, 9, 10, 15, 16
 */
function ImageViewerLayout({ item, onClose }) {
  const { openGetInfo, openDeleteFolder } = useLayout();
  const [prevPropItem, setPrevPropItem] = useState(item);
  const [currentItem, setCurrentItem] = useState(item);
  const [prevCurrentItem, setPrevCurrentItem] = useState(item);
  const [playlist, setPlaylist] = useState(() => item?.playlist || []);
  const [slideAnimation, setSlideAnimation] = useState(null);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [fitScale, setFitScale] = useState(1);
  const [prevRotation, setPrevRotation] = useState(rotationDeg);
  const currentItemRef = useRef(currentItem);

  // Đồng bộ trạng thái trực tiếp trong quá trình render khi prop item từ bên ngoài thay đổi (theo React Docs)
  if (item !== prevPropItem) {
    setPrevPropItem(item);
    setCurrentItem(item);
    setPrevCurrentItem(item);
    setPlaylist(item?.playlist || []);
    setSlideAnimation(null);
    setRotationDeg(0);
    setFitScale(1);
  } else if (currentItem !== prevCurrentItem) {
    // Khôi phục góc xoay về 0° khi chuyển sang ảnh khác trong danh sách
    setPrevCurrentItem(currentItem);
    setRotationDeg(0);
    setFitScale(1);
  }

  // Khôi phục fitScale về 1 khi góc xoay quay về vị trí thẳng (0° hoặc 180°)
  if (rotationDeg !== prevRotation) {
    setPrevRotation(rotationDeg);
    if (rotationDeg % 180 === 0) {
      setFitScale(1);
    }
  }

  useEffect(() => {
    currentItemRef.current = currentItem;
  }, [currentItem]);

  const { imageSrc, isLoading, error } = useImageLoader(currentItem);
  const [isHeaderVisible, setIsHeaderVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(checkIsFullscreen());
  const containerRef = useRef(null);
  const imageRef = useRef(null);
  const hideTimerRef = useRef(null);

  // Tự động tính toán lại hệ số fitScale khi ảnh nạp xong
  const handleImageLoad = useCallback(() => {
    if (rotationDeg % 180 === 0) return;
    const container = containerRef.current;
    const img = imageRef.current;
    if (!container || !img) return;
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    const iw = img.offsetWidth;
    const ih = img.offsetHeight;
    if (cw > 0 && ch > 0 && ih > 0) {
      setFitScale(calculateRotatedFitScale(cw, ch, iw, ih, rotationDeg));
    }
  }, [rotationDeg]);

  // Cập nhật fitScale bù trừ kích thước khi xoay 90°/270° hoặc khi co giãn kích thước cửa sổ
  useLayoutEffect(() => {
    if (rotationDeg % 180 === 0) return;
    const container = containerRef.current;
    const img = imageRef.current;
    if (!container || !img) return;

    const measureAndFit = () => {
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      const iw = img.offsetWidth;
      const ih = img.offsetHeight;
      if (cw > 0 && ch > 0 && ih > 0) {
        setFitScale(calculateRotatedFitScale(cw, ch, iw, ih, rotationDeg));
      }
    };

    measureAndFit();

    window.addEventListener('resize', measureAndFit);
    return () => window.removeEventListener('resize', measureAndFit);
  }, [rotationDeg, imageSrc]);

  // Đặt lại bộ đếm 10 giây tự động ẩn Header mỗi khi người dùng có tương tác
  const resetHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }

    if (isHeaderVisible) {
      hideTimerRef.current = setTimeout(() => {
        setIsHeaderVisible(false);
      }, 10000);
    }
  }, [isHeaderVisible]);

  useEffect(() => {
    resetHideTimer();
    return () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
      }
    };
  }, [resetHideTimer]);

  const {
    zoomScale,
    isZoomed,
    transformOrigin,
    panOffset,
    isDragging,
    handleCenterClick: handleZoomCenterClick,
    resetZoom,
  } = usePhotoZoom(imageRef, containerRef, { rotationDeg, fitScale });

  // Khôi phục zoom về 100% khi đổi ảnh
  useEffect(() => {
    resetZoom();
  }, [currentItem, resetZoom]);

  // Xử lý xoay ảnh thêm 90° theo chiều kim đồng hồ khi người dùng nhấp nút Rotate (chỉ qua sự kiện click)
  const handleRotate = useCallback((e) => {
    e?.stopPropagation?.();
    resetHideTimer();
    setRotationDeg((prev) => prev + 90);
  }, [resetHideTimer]);

  // Điều hướng chuyển về ảnh trước đó trong danh sách (chặn khi ở ảnh đầu tiên, không cho loop)
  const goToPreviousPhoto = useCallback(() => {
    resetHideTimer();
    const curIdx = currentItem?.currentIndex || 1;
    if (curIdx <= 1 || playlist.length <= 1) return;

    const prevIdx = curIdx - 2;
    const prevItem = playlist[prevIdx];
    if (prevItem) {
      setSlideAnimation('slide-from-left');
      setCurrentItem({
        ...prevItem,
        currentIndex: prevIdx + 1,
        totalCount: playlist.length,
        playlist,
      });
    }
  }, [playlist, currentItem, resetHideTimer]);

  // Điều hướng chuyển tới ảnh kế tiếp trong danh sách (chặn khi ở ảnh cuối cùng, không cho loop)
  const goToNextPhoto = useCallback(() => {
    resetHideTimer();
    const curIdx = currentItem?.currentIndex || 1;
    if (curIdx >= playlist.length || playlist.length <= 1) return;

    const nextIdx = curIdx;
    const nextItem = playlist[nextIdx];
    if (nextItem) {
      setSlideAnimation('slide-from-right');
      setCurrentItem({
        ...nextItem,
        currentIndex: nextIdx + 1,
        totalCount: playlist.length,
        playlist,
      });
    }
  }, [playlist, currentItem, resetHideTimer]);

  // Xử lý sự kiện khi có tệp bị xóa (nhận qua WebSocket filesystem_event hoặc CustomEvent items-deleted)
  const handleItemDeletedEvent = useCallback((eventData) => {
    if (!eventData) return;

    setPlaylist((prevPlaylist) => {
      const matchInPlaylist = prevPlaylist.some((it) => isDeletedItemMatch(it, eventData));
      const matchInCurrent = isDeletedItemMatch(currentItemRef.current, eventData);

      if (!matchInPlaylist && !matchInCurrent) {
        return prevPlaylist;
      }

      const updatedPlaylist = prevPlaylist.filter((it) => !isDeletedItemMatch(it, eventData));

      if (updatedPlaylist.length === 0) {
        onClose?.();
        return [];
      }

      if (matchInCurrent) {
        const curIdx = currentItemRef.current?.currentIndex || 1;
        const isLastPhotoDeleted = (curIdx - 1) >= updatedPlaylist.length;
        const targetIdx = isLastPhotoDeleted ? (updatedPlaylist.length - 1) : (curIdx - 1);
        const nextItem = updatedPlaylist[targetIdx];
        const nextIndex = targetIdx + 1;
        const nextTotal = updatedPlaylist.length;

        // Nếu xóa ảnh cuối cùng, ảnh trước đó trượt từ trái sang; nếu còn ảnh phía sau thì trượt từ phải sang
        setSlideAnimation(isLastPhotoDeleted ? 'slide-from-left' : 'slide-from-right');
        setCurrentItem({
          ...nextItem,
          currentIndex: nextIndex,
          totalCount: nextTotal,
          playlist: updatedPlaylist,
        });
      } else {
        const curKey = currentItemRef.current?.itemKey || currentItemRef.current?.path || currentItemRef.current?.name;
        const foundIdx = updatedPlaylist.findIndex((it) => (it.itemKey || it.path || it.name) === curKey);
        const newIndex = foundIdx !== -1 ? foundIdx + 1 : 1;
        setCurrentItem((prev) => ({
          ...prev,
          currentIndex: newIndex,
          totalCount: updatedPlaylist.length,
          playlist: updatedPlaylist,
        }));
      }

      return updatedPlaylist;
    });
  }, [onClose]);

  // Lắng nghe sự kiện xóa từ WebSocket realtime và CustomEvent nội bộ
  useEffect(() => {
    const unsubscribeWs = subscribeFilesystemEvents((event) => {
      if (!event) return;
      const eventType = event.type;
      if (eventType === 'file_deleted' || eventType === 'items_deleted' || eventType === 'folder_deleted') {
        handleItemDeletedEvent(event);
      }
    });

    const handleCustomItemsDeleted = (e) => {
      handleItemDeletedEvent(e?.detail);
    };

    window.addEventListener('items-deleted', handleCustomItemsDeleted);

    return () => {
      unsubscribeWs();
      window.removeEventListener('items-deleted', handleCustomItemsDeleted);
    };
  }, [handleItemDeletedEvent]);

  // Lắng nghe sự kiện thay đổi trạng thái fullscreen của trình duyệt
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(checkIsFullscreen());
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        return;
      }

      resetHideTimer();

      if (e.key === 'Escape') {
        if (checkIsFullscreen()) {
          exitElementFullscreen();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        onClose?.();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        e.stopPropagation();
        openGetInfo?.(currentItem);
        return;
      }

      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        e.stopPropagation();
        openDeleteFolder?.(currentItem);
        return;
      }

      if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        togglePhotoFullscreen(containerRef.current);
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        goToPreviousPhoto();
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        goToNextPhoto();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [onClose, openGetInfo, openDeleteFolder, currentItem, goToPreviousPhoto, goToNextPhoto, resetHideTimer]);

  const handleLeftClick = (e) => {
    e?.stopPropagation?.();
    goToPreviousPhoto();
  };

  const handleCenterClick = (e) => {
    handleZoomCenterClick(e, () => {
      setIsHeaderVisible((prev) => !prev);
    });
  };

  const handleRightClick = (e) => {
    e?.stopPropagation?.();
    goToNextPhoto();
  };

  const handleFullscreenToggle = (e) => {
    e?.stopPropagation?.();
    resetHideTimer();
    togglePhotoFullscreen(containerRef.current);
  };

  const currentKey = currentItem?.itemKey || currentItem?.path || currentItem?.name || 'current-photo';
  const curIdx = currentItem?.currentIndex || 1;
  const hasPrevious = !isZoomed && playlist.length > 1 && curIdx > 1;
  const hasNext = !isZoomed && playlist.length > 1 && curIdx < playlist.length;

  return (
    <div
      ref={containerRef}
      className="image-viewer-layout"
      role="dialog"
      aria-modal="true"
      aria-label={`Image Viewer - ${currentItem?.name || ''}`}
    >
      <ImageViewerHeader
        item={currentItem}
        onClose={onClose}
        onRotate={handleRotate}
        isVisible={isHeaderVisible}
        onInteract={resetHideTimer}
        isFullscreen={isFullscreen}
      />

      {/* Khung tương tác: Lớp nền 100% nhận click Toggle Header. Khi không zoom, hiển thị 2 khối 15% x 40% ở giữa 2 mép */}
      <div
        className="image-viewer-layout__interaction-layer"
        onClick={handleCenterClick}
        role="button"
        tabIndex={-1}
        aria-label={isZoomed ? "Zoomed photo canvas" : "Toggle controls"}
      >
        {hasPrevious && (
          <div
            className="image-viewer-layout__zone-left"
            onClick={handleLeftClick}
            role="button"
            tabIndex={-1}
            aria-label="Previous photo"
          >
            <div className="image-viewer-layout__nav-btn image-viewer-layout__nav-btn--left">
              <ChevronLeft className="image-viewer-layout__nav-icon" />
            </div>
          </div>
        )}

        {hasNext && (
          <div
            className="image-viewer-layout__zone-right"
            onClick={handleRightClick}
            role="button"
            tabIndex={-1}
            aria-label="Next photo"
          >
            <div className="image-viewer-layout__nav-btn image-viewer-layout__nav-btn--right">
              <ChevronRight className="image-viewer-layout__nav-icon" />
            </div>
          </div>
        )}
      </div>

      <ImageViewerFullscreenButton
        isFullscreen={isFullscreen}
        onClick={handleFullscreenToggle}
        isVisible={isHeaderVisible}
      />

      {/* Sân khấu trình chiếu hình ảnh và loading với hiệu ứng trượt animation */}
      <div
        key={currentKey}
        className={`image-viewer-layout__stage ${slideAnimation ? `image-viewer-layout__stage--${slideAnimation}` : ''}`.trim()}
        onAnimationEnd={() => setSlideAnimation(null)}
      >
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
            ref={imageRef}
            src={imageSrc}
            alt={currentItem?.name || 'Image'}
            onLoad={handleImageLoad}
            className="image-viewer-layout__img"
            style={{
              transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomScale * fitScale}) rotate(${rotationDeg}deg)`,
              transformOrigin,
              transition: isDragging ? 'none' : 'transform 0.15s ease-out',
            }}
            draggable={false}
          />
        )}
      </div>
    </div>
  );
}

export default ImageViewerLayout;
