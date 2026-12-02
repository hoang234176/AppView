import { useState, useCallback, useRef, useEffect } from 'react';
import {
  calculatePanBounds,
  clampPanOffset,
  calculateContainedVideoDimensions,
} from '../utils/mediaUtils';

/**
 * useVideoZoom - Hook quản lý tỷ lệ thu phóng (Zoom) và kéo rê vùng phát video (Pan / Drag)
 * - Lăn chuột (Wheel / Trackpad): Thu phóng liên tục từ 100% (scale = 1) đến tối đa 600% (scale = 6)
 * - Kéo rê (Drag / Pan): Nhấn giữ chuột trái di chuyển vùng hiển thị video khi đang phóng to (scale > 1)
 * - Nhấp đúp (Double Click): Phóng nhanh lên 200% tại vị trí trỏ chuột và thu về 100% khi nhấp đúp lần nữa
 * - Kiểm tra lề (Boundary Clamping): Kẹp chặt biên độ theo thời gian thực dựa trên kích thước thực tế của video,
 *   ngăn chặn tuyệt đối việc lề video bị rời khỏi lề màn hình web hoặc trôi dạt tạo khoảng trống đen
 * - Phân tách thao tác: Phân biệt rõ ràng giữa Single Click (toggle Header/Footer), Double Click (Zoom) và Drag (kéo vùng phát)
 *
 * Tuân thủ Quy tắc 8 (try-catch-finally), Quy tắc 10 (Logic & Presentation Isolation), Quy tắc 15 và Quy tắc 16
 *
 * @param {import('react').RefObject<HTMLVideoElement | null>} [videoRef]
 * @param {import('react').RefObject<HTMLElement | null>} [containerRef]
 * @param {{ rotationDeg?: number, fitScale?: number }} [options]
 */
export default function useVideoZoom(videoRef, containerRef, { rotationDeg = 0, fitScale = 1 } = {}) {
  const [zoomScale, setZoomScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const clickTimerRef = useRef(null);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const panOffsetRef = useRef({ x: 0, y: 0 });
  const zoomScaleRef = useRef(1);
  const rotationDegRef = useRef(rotationDeg);
  const fitScaleRef = useRef(fitScale);
  const hasDraggedRef = useRef(false);

  useEffect(() => {
    panOffsetRef.current = panOffset;
  }, [panOffset]);

  useEffect(() => {
    zoomScaleRef.current = zoomScale;
  }, [zoomScale]);

  useEffect(() => {
    rotationDegRef.current = rotationDeg;
  }, [rotationDeg]);

  useEffect(() => {
    fitScaleRef.current = fitScale;
  }, [fitScale]);

  const isZoomed = zoomScale > 1;

  // Tính toán giới hạn kéo rê (Pan Bounds) cho một hệ số zoomScale nhất định
  const getBoundsForScale = useCallback((targetZoomScale) => {
    try {
      const container = containerRef?.current;
      const video = videoRef?.current;
      if (!container || !video) {
        return { maxPanX: 0, maxPanY: 0 };
      }

      const cw = container.clientWidth;
      const ch = container.clientHeight;
      if (cw <= 0 || ch <= 0) {
        return { maxPanX: 0, maxPanY: 0 };
      }

      const vw = video.videoWidth || video.offsetWidth;
      const vh = video.videoHeight || video.offsetHeight;
      const { width: renderedW, height: renderedH } = calculateContainedVideoDimensions(
        cw,
        ch,
        vw,
        vh
      );

      return calculatePanBounds({
        containerWidth: cw,
        containerHeight: ch,
        imageWidth: renderedW,
        imageHeight: renderedH,
        rotationDeg: rotationDegRef.current,
        scale: targetZoomScale * fitScaleRef.current,
      });
    } catch (err) {
      console.error('[useVideoZoom] Error calculating pan bounds:', err);
      return { maxPanX: 0, maxPanY: 0 };
    } finally {
      // Hoàn tất getBoundsForScale
    }
  }, [containerRef, videoRef]);

  // Khôi phục về kích thước và vị trí ban đầu 100%
  const resetZoom = useCallback(() => {
    try {
      setZoomScale(1);
      setPanOffset({ x: 0, y: 0 });
      hasDraggedRef.current = false;
    } catch (err) {
      console.error('[useVideoZoom] Error resetting zoom:', err);
    } finally {
      // Hoàn tất resetZoom
    }
  }, []);

  // Xử lý phóng to 200% hoặc thu nhỏ về 100% khi nhấp đúp
  const handleDoubleClick = useCallback((e) => {
    try {
      setZoomScale((prevScale) => {
        if (prevScale > 1) {
          setPanOffset({ x: 0, y: 0 });
          return 1;
        }

        const targetScale = 2;
        const container = containerRef?.current;
        if (container && e) {
          const rect = container.getBoundingClientRect();
          const centerX = rect.left + rect.width / 2;
          const centerY = rect.top + rect.height / 2;
          const deltaX = e.clientX - centerX;
          const deltaY = e.clientY - centerY;

          const rawPanX = -deltaX;
          const rawPanY = -deltaY;

          const bounds = getBoundsForScale(targetScale);
          const clamped = clampPanOffset({ x: rawPanX, y: rawPanY }, bounds);
          setPanOffset(clamped);
        } else {
          setPanOffset({ x: 0, y: 0 });
        }

        return targetScale;
      });
    } catch (err) {
      console.error('[useVideoZoom] Error in handleDoubleClick:', err);
    } finally {
      // Hoàn tất handleDoubleClick
    }
  }, [containerRef, getBoundsForScale]);

  // Xử lý sự kiện lăn chuột (wheel) để thu phóng từ 100% (scale = 1) đến tối đa 600% (scale = 6)
  useEffect(() => {
    const container = containerRef?.current;
    if (!container) return;

    const handleWheel = (e) => {
      try {
        if (e.target.closest('.video-viewer-footer, .video-viewer-header, .video-viewer-layout__nav-vertical')) {
          return;
        }

        e.preventDefault();

        // Hệ số thu phóng liên tục theo deltaY: cuộn lên phóng to, cuộn xuống thu nhỏ
        const zoomFactor = 1 - e.deltaY * 0.0025;

        setZoomScale((prevScale) => {
          let nextScale = prevScale * zoomFactor;

          if (nextScale <= 1.05) {
            setPanOffset({ x: 0, y: 0 });
            return 1;
          }

          if (nextScale > 6) {
            nextScale = 6;
          } else {
            nextScale = Number(nextScale.toFixed(2));
          }

          const rect = container.getBoundingClientRect();
          const centerX = rect.left + rect.width / 2;
          const centerY = rect.top + rect.height / 2;
          const mouseRelX = e.clientX - centerX;
          const mouseRelY = e.clientY - centerY;

          const currentPan = panOffsetRef.current;
          const scaleRatio = nextScale / prevScale;

          // Giữ điểm dưới con trỏ chuột không đổi vị trí
          const rawPanX = mouseRelX - (mouseRelX - currentPan.x) * scaleRatio;
          const rawPanY = mouseRelY - (mouseRelY - currentPan.y) * scaleRatio;

          const bounds = getBoundsForScale(nextScale);
          const clamped = clampPanOffset({ x: rawPanX, y: rawPanY }, bounds);
          setPanOffset(clamped);

          return nextScale;
        });
      } catch (err) {
        console.error('[useVideoZoom] Error handling wheel zoom:', err);
      } finally {
        // Hoàn tất handleWheel
      }
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      container.removeEventListener('wheel', handleWheel);
    };
  }, [containerRef, getBoundsForScale]);

  // Lắng nghe mousedown để bắt đầu kéo rê vùng phát khi scale > 1
  useEffect(() => {
    const container = containerRef?.current;
    if (!container || !isZoomed) return;

    const handleMouseDown = (e) => {
      try {
        if (e.button !== 0) return; // Chỉ nhận chuột trái
        if (e.target.closest('.video-viewer-footer, .video-viewer-header, .video-viewer-layout__nav-vertical')) {
          return;
        }

        dragStartRef.current = {
          x: e.clientX,
          y: e.clientY,
          panX: panOffsetRef.current.x,
          panY: panOffsetRef.current.y,
        };
        hasDraggedRef.current = false;
        setIsDragging(true);
      } catch (err) {
        console.error('[useVideoZoom] Error in handleMouseDown:', err);
      } finally {
        // Hoàn tất handleMouseDown
      }
    };

    container.addEventListener('mousedown', handleMouseDown);
    return () => {
      container.removeEventListener('mousedown', handleMouseDown);
    };
  }, [containerRef, isZoomed]);

  // Lắng nghe mousemove và mouseup trên window khi đang kéo rê
  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e) => {
      try {
        const dx = e.clientX - dragStartRef.current.x;
        const dy = e.clientY - dragStartRef.current.y;

        if (Math.hypot(dx, dy) > 4) {
          hasDraggedRef.current = true;
        }

        const rawX = dragStartRef.current.panX + dx;
        const rawY = dragStartRef.current.panY + dy;

        const bounds = getBoundsForScale(zoomScaleRef.current);
        const clamped = clampPanOffset({ x: rawX, y: rawY }, bounds);
        setPanOffset(clamped);
      } catch (err) {
        console.error('[useVideoZoom] Error in handleMouseMove:', err);
      } finally {
        // Hoàn tất handleMouseMove
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, getBoundsForScale]);

  // Tự động kẹp lại vị trí video về sát lề web khi góc xoay hoặc fitScale thay đổi
  useEffect(() => {
    if (zoomScale <= 1) return;
    const rafId = requestAnimationFrame(() => {
      try {
        const bounds = getBoundsForScale(zoomScale);
        setPanOffset((prev) => clampPanOffset(prev, bounds));
      } catch (err) {
        console.error('[useVideoZoom] Error re-clamping pan offset on rotation/scale:', err);
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [rotationDeg, fitScale, zoomScale, getBoundsForScale]);

  // Tự động kẹp lại vị trí video khi kích thước cửa sổ trình duyệt thay đổi
  useEffect(() => {
    const handleResize = () => {
      try {
        if (zoomScaleRef.current > 1) {
          const bounds = getBoundsForScale(zoomScaleRef.current);
          setPanOffset((prev) => clampPanOffset(prev, bounds));
        }
      } catch (err) {
        console.error('[useVideoZoom] Error re-clamping pan offset on resize:', err);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [getBoundsForScale]);

  // Phân biệt Single Click (toggle Header/Footer), Double Click (Zoom), và Drag
  const handleCenterClick = useCallback((e, onSingleClick) => {
    try {
      if (hasDraggedRef.current) {
        hasDraggedRef.current = false;
        return;
      }

      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }

      if (e.detail === 1) {
        clickTimerRef.current = setTimeout(() => {
          onSingleClick?.();
        }, 240);
      } else if (e.detail === 2) {
        handleDoubleClick(e);
      }
    } catch (err) {
      console.error('[useVideoZoom] Error in handleCenterClick:', err);
    } finally {
      // Hoàn tất handleCenterClick
    }
  }, [handleDoubleClick]);

  // Dọn dẹp timer khi unmount
  useEffect(() => {
    return () => {
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
      }
    };
  }, []);

  const effectivePanOffset = zoomScale > 1 ? panOffset : { x: 0, y: 0 };

  return {
    zoomScale,
    isZoomed,
    panOffset: effectivePanOffset,
    isDragging,
    handleDoubleClick,
    handleCenterClick,
    resetZoom,
  };
}
