import { useState, useCallback, useRef, useEffect } from 'react';
import { calculatePanBounds, clampPanOffset } from '../utils/mediaUtils';

/**
 * usePhotoZoom - Hook quản lý tỷ lệ thu phóng (Zoom) và kéo rê ảnh (Pan / Drag)
 * Hỗ trợ nhấp đúp (Double Click) để phóng to 200% và nhấp đúp lần nữa để khôi phục 100%
 * Hỗ trợ cuộn chuột (Mouse Wheel / Trackpad) phóng to liên tục lên tối đa 600% (scale = 6) và tối thiểu 100% (scale = 1)
 * Hỗ trợ kéo rê ảnh (Pan / Drag) mượt mà khi đang ở trạng thái phóng to (scale > 1)
 * Giới hạn biên chặt chẽ (Boundary Clamping) giúp ảnh luôn tự động ôm sát lề web khi kéo hoặc thu phóng, không bị trôi lơ lửng
 * Phân tách mượt mà giữa Single Click (toggle Header), Double Click (Zoom), và thao tác Kéo chuột
 * Tuân thủ Quy tắc 10 (Logic & Presentation Isolation) và Quy tắc 16 (Component Decomposition & Extensibility)
 * @param {import('react').RefObject<HTMLImageElement | null>} [imageRef]
 * @param {import('react').RefObject<HTMLElement | null>} [containerRef]
 * @param {{ rotationDeg?: number, fitScale?: number }} [options]
 */
export default function usePhotoZoom(imageRef, containerRef, { rotationDeg = 0, fitScale = 1 } = {}) {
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

  // Tính toán giới hạn kéo rê cho một hệ số zoomScale nhất định
  const getBoundsForScale = useCallback((targetZoomScale) => {
    const container = containerRef?.current;
    const img = imageRef?.current;
    if (!container || !img) {
      return { maxPanX: 0, maxPanY: 0 };
    }
    return calculatePanBounds({
      containerWidth: container.clientWidth,
      containerHeight: container.clientHeight,
      imageWidth: img.offsetWidth,
      imageHeight: img.offsetHeight,
      rotationDeg: rotationDegRef.current,
      scale: targetZoomScale * fitScaleRef.current,
    });
  }, [containerRef, imageRef]);

  // Khôi phục về kích thước và vị trí ban đầu 100%
  const resetZoom = useCallback(() => {
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
    hasDraggedRef.current = false;
  }, []);

  // Xử lý phóng to 200% hoặc thu nhỏ về 100%
  const handleDoubleClick = useCallback((e) => {
    setZoomScale((prevScale) => {
      if (prevScale > 1) {
        setPanOffset({ x: 0, y: 0 });
        return 1;
      }

      // Phóng to 200% (targetScale = 2)
      const targetScale = 2;
      const container = containerRef?.current;
      if (container && e) {
        const rect = container.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const deltaX = e.clientX - centerX;
        const deltaY = e.clientY - centerY;

        // Dịch chuyển ngược hướng click để đưa vùng click về trung tâm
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
  }, [containerRef, getBoundsForScale]);

  // Xử lý sự kiện cuộn chuột (wheel) để thu phóng từ 100% (scale = 1) đến tối đa 600% (scale = 6)
  useEffect(() => {
    const container = containerRef?.current;
    if (!container) return;

    const handleWheel = (e) => {
      // Ngăn chặn hành vi cuộn hoặc bounce trang mặc định của trình duyệt
      e.preventDefault();

      // Hệ số thu phóng liên tục theo deltaY: cuộn lên (deltaY < 0) phóng to, cuộn xuống (deltaY > 0) thu nhỏ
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

        // Tự động tính toán điểm neo theo con trỏ chuột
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
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      container.removeEventListener('wheel', handleWheel);
    };
  }, [containerRef, getBoundsForScale]);

  // Lắng nghe sự kiện nhấn giữ chuột (mousedown) để kéo rê ảnh khi đang phóng to
  useEffect(() => {
    const container = containerRef?.current;
    if (!container || !isZoomed) return;

    const handleMouseDown = (e) => {
      if (e.button !== 0) return; // Chỉ nhận chuột trái
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        panX: panOffsetRef.current.x,
        panY: panOffsetRef.current.y,
      };
      hasDraggedRef.current = false;
      setIsDragging(true);
    };

    container.addEventListener('mousedown', handleMouseDown);
    return () => {
      container.removeEventListener('mousedown', handleMouseDown);
    };
  }, [containerRef, isZoomed]);

  // Lắng nghe mousemove và mouseup trên window khi đang kéo ảnh
  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e) => {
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

  // Tự động kẹp lại vị trí ảnh về sát lề web khi góc xoay hoặc fitScale thay đổi
  useEffect(() => {
    if (zoomScale <= 1) return;
    const rafId = requestAnimationFrame(() => {
      const bounds = getBoundsForScale(zoomScale);
      setPanOffset((prev) => clampPanOffset(prev, bounds));
    });
    return () => cancelAnimationFrame(rafId);
  }, [rotationDeg, fitScale, zoomScale, getBoundsForScale]);

  // Tự động kẹp lại vị trí ảnh khi cửa sổ trình duyệt thay đổi kích thước
  useEffect(() => {
    const handleResize = () => {
      if (zoomScaleRef.current > 1) {
        const bounds = getBoundsForScale(zoomScaleRef.current);
        setPanOffset((prev) => clampPanOffset(prev, bounds));
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [getBoundsForScale]);

  // Bộ điều phối nhấp chuột vùng giữa: Phân biệt Single Click (toggle Header), Double Click (Zoom), và Drag
  const handleCenterClick = useCallback((e, onSingleClick) => {
    // Nếu vừa thực hiện thao tác kéo rê ảnh, không kích hoạt click toggle Header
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
    transformOrigin: 'center center',
    panOffset: effectivePanOffset,
    isDragging,
    handleDoubleClick,
    handleCenterClick,
    resetZoom,
  };
}
