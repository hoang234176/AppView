import { useState, useRef, useEffect, useCallback } from 'react';

/**
 * Kiểm tra hai Set có cùng các phần tử hay không để tránh trigger re-render dư thừa.
 */
export function areSetsEqual(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

/**
 * Tính toán tập hợp các item được chọn dựa trên vùng chọn hình chữ nhật và cờ toggle (Cmd/Ctrl).
 * Nếu isToggle = true: đảo trạng thái chọn (XOR) của các item nằm trong khung chữ nhật so với trạng thái ban đầu.
 * Nếu isToggle = false: chỉ chọn các item hiện đang giao cắt với khung chữ nhật.
 */
export function computeMarqueeSelection(initialKeys, intersectingKeys, isToggle) {
  if (!isToggle) {
    return intersectingKeys;
  }
  const result = new Set(initialKeys || []);
  for (const key of intersectingKeys) {
    if (result.has(key)) {
      result.delete(key);
    } else {
      result.add(key);
    }
  }
  return result;
}

/**
 * Xác định danh sách key của các item giao cắt với khung marquee trong bộ nhớ RAM.
 */
export function findIntersectingItemKeys(cached, unclampedBox, currentScrollTop) {
  if (!cached || !cached.items) return new Set();
  const cachedScrollDelta = currentScrollTop - cached.initialScrollTop;
  const intersectingKeys = new Set();
  const items = cached.items;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const itemTop = item.initialTop - cachedScrollDelta;
    const itemBottom = item.initialBottom - cachedScrollDelta;

    const isIntersecting = !(
      unclampedBox.right < item.left ||
      unclampedBox.left > item.right ||
      unclampedBox.bottom < itemTop ||
      unclampedBox.top > itemBottom
    );

    if (isIntersecting) {
      intersectingKeys.add(item.key);
    }
  }

  return intersectingKeys;
}

/**
 * Kiểm tra phần tử DOM kích hoạt mousedown có phải là phần tử tương tác cần bỏ qua kéo chọn hay không.
 */
export function isIgnoredDragTarget(target) {
  if (!target) return false;
  const isMediaPreviewOrName = Boolean(
    target.closest(
      '.media-card__name, .media-card__img, .folder-preview-icon, .media-card__folded-doc, .media-card__video-wrapper, .media-card__play-badge, .media-card__copy-progress'
    )
  );

  return (
    isMediaPreviewOrName ||
    Boolean(
      target.closest('button') ||
      target.closest('a') ||
      target.closest('input') ||
      target.closest('.sidebar-resizer') ||
      target.closest('.header-more-menu') ||
      target.closest('.folder-context-menu')
    )
  );
}

/**
 * Tính toán tốc độ cuộn tự động khi rê chuột gần mép trên hoặc dưới của khung nhìn.
 */
export function calculateAutoScrollSpeed(clientY, scrollRect, maxScroll, scrollTop) {
  const EDGE_THRESHOLD = 48;
  const distTop = clientY - scrollRect.top;
  const distBottom = scrollRect.bottom - clientY;

  if (distTop < EDGE_THRESHOLD && scrollTop > 0) {
    return -Math.max(2, Math.min(18, Math.round((EDGE_THRESHOLD - distTop) / 2.5)));
  }
  if (distBottom < EDGE_THRESHOLD && scrollTop < maxScroll - 1) {
    return Math.max(2, Math.min(18, Math.round((EDGE_THRESHOLD - distBottom) / 2.5)));
  }
  return 0;
}

/**
 * Custom Hook quản lý tính năng kéo chuột tạo khung vùng chọn nhiều mục (Drag-to-Select / Marquee)
 * Tối ưu hóa hiệu năng cao:
 * - Cache Bounding Rect vào RAM khi bắt đầu kéo, không gọi getBoundingClientRect() khi rê chuột (triệt tiêu Layout Thrashing).
 * - Cập nhật trực tiếp style của SelectionBox qua boxRef DOM (không re-render component cha ContentsView).
 * - Hỗ trợ Cmd/Ctrl + kéo chuột: giữ nguyên lựa chọn trước đó và đảo trạng thái (XOR toggle) như macOS Finder.
 * - Chỉ gọi onSelectionChange khi tập hợp các mục được chọn thực sự thay đổi.
 * - Đồng bộ hóa vòng lặp tính toán và vẽ qua requestAnimationFrame.
 * - Tuân thủ Quy tắc 8 (try-catch-finally), Quy tắc 16 (tách hàm con < 35 dòng), và quy tắc không thêm padding/margin.
 */
export default function useDragSelect({
  containerRef,
  isSidebarResizing = false,
  selectedKeys = new Set(),
  onSelectionChange,
  onClearSelection,
}) {
  const [isDragging, setIsDragging] = useState(false);
  const boxRef = useRef(null);

  const callbacksRef = useRef({ onSelectionChange, onClearSelection });
  useEffect(() => {
    callbacksRef.current = { onSelectionChange, onClearSelection };
  }, [onSelectionChange, onClearSelection]);

  const selectedKeysRef = useRef(selectedKeys);
  useEffect(() => {
    selectedKeysRef.current = selectedKeys;
  }, [selectedKeys]);

  const isSidebarResizingRef = useRef(isSidebarResizing);
  useEffect(() => {
    isSidebarResizingRef.current = isSidebarResizing;
  }, [isSidebarResizing]);

  const dragStateRef = useRef({
    isMouseDown: false,
    hasExceededThreshold: false,
    startClientX: 0,
    startClientY: 0,
    currentClientX: 0,
    currentClientY: 0,
    initialScrollTop: 0,
    isToggle: false,
    initialSelectedKeys: new Set(),
  });

  const cachedItemsRef = useRef(null);
  const prevSelectedRef = useRef(new Set());
  const scrollSpeedRef = useRef(0);
  const animFrameRef = useRef(null);

  // Cache tọa độ Bounding Rect của các item vào bộ nhớ RAM khi bắt đầu kéo
  const cacheItemRects = useCallback(() => {
    try {
      const container = containerRef.current;
      if (!container) return;

      const scrollEl = container.closest('.main-content') || document.querySelector('.main-content');
      const currentScrollTop = scrollEl ? scrollEl.scrollTop : 0;

      const itemEls = container.querySelectorAll('[data-item-key]');
      const items = [];

      itemEls.forEach((el) => {
        const key = el.getAttribute('data-item-key');
        if (key) {
          const rect = el.getBoundingClientRect();
          items.push({
            key,
            left: rect.left,
            right: rect.right,
            initialTop: rect.top,
            initialBottom: rect.bottom,
          });
        }
      });

      cachedItemsRef.current = {
        initialScrollTop: currentScrollTop,
        items,
      };
    } catch (err) {
      console.error('[useDragSelect] Error caching item rects:', err);
    }
  }, [containerRef]);

  // Cập nhật tọa độ hiển thị của khung và kiểm tra va chạm bằng phép toán số học trong RAM
  const updateBoxAndIntersections = useCallback(() => {
    try {
      const container = containerRef.current;
      if (!container) return;

      const scrollEl = container.closest('.main-content') || document.querySelector('.main-content');
      if (!scrollEl) return;

      const mainRect = scrollEl.getBoundingClientRect();
      const state = dragStateRef.current;
      const currentScrollTop = scrollEl.scrollTop;
      const scrollDelta = currentScrollTop - state.initialScrollTop;

      const clampedCurrentX = Math.max(mainRect.left, Math.min(state.currentClientX, mainRect.right));
      const clampedStartX = Math.max(mainRect.left, Math.min(state.startClientX, mainRect.right));

      const effectiveAnchorY = state.startClientY - scrollDelta;
      const clampedAnchorY = Math.max(mainRect.top, Math.min(effectiveAnchorY, mainRect.bottom));
      const clampedCurrentY = Math.max(mainRect.top, Math.min(state.currentClientY, mainRect.bottom));

      const boxViewport = {
        left: Math.min(clampedStartX, clampedCurrentX),
        top: Math.min(clampedAnchorY, clampedCurrentY),
        right: Math.max(clampedStartX, clampedCurrentX),
        bottom: Math.max(clampedAnchorY, clampedCurrentY),
      };

      const width = Math.round(boxViewport.right - boxViewport.left);
      const height = Math.round(boxViewport.bottom - boxViewport.top);

      const boxEl = boxRef.current;
      if (boxEl) {
        if (width > 0 && height > 0) {
          boxEl.style.display = 'block';
          boxEl.style.left = `${Math.round(boxViewport.left)}px`;
          boxEl.style.top = `${Math.round(boxViewport.top)}px`;
          boxEl.style.width = `${width}px`;
          boxEl.style.height = `${height}px`;
        } else {
          boxEl.style.display = 'none';
        }
      }

      const unclampedBox = {
        left: Math.min(clampedStartX, clampedCurrentX),
        top: Math.min(effectiveAnchorY, state.currentClientY),
        right: Math.max(clampedStartX, clampedCurrentX),
        bottom: Math.max(effectiveAnchorY, state.currentClientY),
      };

      const cached = cachedItemsRef.current;
      if (!cached) return;

      const intersectingKeys = findIntersectingItemKeys(cached, unclampedBox, currentScrollTop);
      const newSelected = computeMarqueeSelection(
        state.initialSelectedKeys,
        intersectingKeys,
        state.isToggle
      );

      if (!areSetsEqual(prevSelectedRef.current, newSelected)) {
        prevSelectedRef.current = newSelected;
        if (callbacksRef.current.onSelectionChange) {
          callbacksRef.current.onSelectionChange(newSelected);
        }
      }
    } catch (err) {
      console.error('[useDragSelect] Error updating box and intersections:', err);
    }
  }, [containerRef]);

  // Vòng lặp requestAnimationFrame đồng bộ với tần số quét màn hình (V-Sync)
  useEffect(() => {
    if (!isDragging) return;

    let isRunning = true;
    const loop = () => {
      try {
        if (!isRunning) return;

        const container = containerRef.current;
        const scrollEl = container?.closest('.main-content') || document.querySelector('.main-content');

        if (scrollEl && scrollSpeedRef.current !== 0) {
          const maxScroll = scrollEl.scrollHeight - scrollEl.clientHeight;
          if (maxScroll <= 4) {
            scrollSpeedRef.current = 0;
          } else if (scrollSpeedRef.current > 0 && scrollEl.scrollTop >= maxScroll) {
            scrollSpeedRef.current = 0;
          } else if (scrollSpeedRef.current < 0 && scrollEl.scrollTop <= 0) {
            scrollSpeedRef.current = 0;
          } else {
            scrollEl.scrollTop += scrollSpeedRef.current;
          }
        }

        updateBoxAndIntersections();
      } catch (err) {
        console.error('[useDragSelect] Error in scroll/render loop:', err);
      } finally {
        if (isRunning) {
          animFrameRef.current = requestAnimationFrame(loop);
        }
      }
    };

    animFrameRef.current = requestAnimationFrame(loop);

    return () => {
      isRunning = false;
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [isDragging, containerRef, updateBoxAndIntersections]);

  // Lắng nghe sự kiện mousemove & mouseup toàn cục trên window
  useEffect(() => {
    const handleMouseMove = (e) => {
      try {
        if (!dragStateRef.current.isMouseDown) return;

        const state = dragStateRef.current;
        state.currentClientX = e.clientX;
        state.currentClientY = e.clientY;

        if (!state.hasExceededThreshold) {
          const dx = e.clientX - state.startClientX;
          const dy = e.clientY - state.startClientY;
          if (Math.hypot(dx, dy) >= 5) {
            state.hasExceededThreshold = true;
            cacheItemRects();
            setIsDragging(true);
            document.body.style.userSelect = 'none';
          } else {
            return;
          }
        }

        const container = containerRef.current;
        const scrollEl = container?.closest('.main-content') || document.querySelector('.main-content');
        if (scrollEl) {
          const maxScroll = scrollEl.scrollHeight - scrollEl.clientHeight;
          if (maxScroll > 4) {
            const scrollRect = scrollEl.getBoundingClientRect();
            scrollSpeedRef.current = calculateAutoScrollSpeed(e.clientY, scrollRect, maxScroll, scrollEl.scrollTop);
          } else {
            scrollSpeedRef.current = 0;
          }
        }
      } catch (err) {
        console.error('[useDragSelect] Error on mousemove:', err);
      }
    };

    const handleMouseUp = (e) => {
      try {
        if (!dragStateRef.current.isMouseDown) return;

        const state = dragStateRef.current;
        const hadDrag = state.hasExceededThreshold;

        state.isMouseDown = false;
        state.hasExceededThreshold = false;
        scrollSpeedRef.current = 0;
        cachedItemsRef.current = null;
        prevSelectedRef.current = new Set();

        if (animFrameRef.current) {
          cancelAnimationFrame(animFrameRef.current);
        }

        if (boxRef.current) {
          boxRef.current.style.display = 'none';
        }

        document.body.style.userSelect = '';
        setIsDragging(false);

        if (hadDrag) {
          const preventClick = (clickEvent) => {
            clickEvent.stopPropagation();
            clickEvent.preventDefault();
          };
          window.addEventListener('click', preventClick, { capture: true, once: true });
        } else if (!state.isToggle && callbacksRef.current.onClearSelection) {
          if (!e.target?.closest('.media-card')) {
            callbacksRef.current.onClearSelection();
          }
        }
      } catch (err) {
        console.error('[useDragSelect] Error on mouseup:', err);
      } finally {
        document.body.style.userSelect = '';
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      document.body.style.userSelect = '';
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [containerRef, cacheItemRects]);

  // Bắt sự kiện mousedown trên container
  const handleMouseDown = useCallback((e) => {
    try {
      if (e.button !== 0) return;
      if (isSidebarResizingRef.current) return;
      if (isIgnoredDragTarget(e.target)) return;

      const isToggle = Boolean(e.metaKey || e.ctrlKey);
      const initialKeys = isToggle ? new Set(selectedKeysRef.current || []) : new Set();
      const container = containerRef.current;
      const scrollEl = container?.closest('.main-content') || document.querySelector('.main-content');

      prevSelectedRef.current = new Set(initialKeys);

      dragStateRef.current = {
        isMouseDown: true,
        hasExceededThreshold: false,
        startClientX: e.clientX,
        startClientY: e.clientY,
        currentClientX: e.clientX,
        currentClientY: e.clientY,
        initialScrollTop: scrollEl ? scrollEl.scrollTop : 0,
        isToggle,
        initialSelectedKeys: initialKeys,
      };
    } catch (err) {
      console.error('[useDragSelect] Error on mousedown:', err);
    }
  }, [containerRef]);

  return {
    isDragging,
    boxRef,
    handleMouseDown,
  };
}
