import { useEffect } from 'react';
import { dispatchVideoKeyboardShortcut } from '../utils/shortcuts/videoShortcuts';

/**
 * Custom Hook lắng nghe và điều phối phím tắt bàn phím cho Trình xem Video
 * Tuân thủ Quy tắc 8 (try-catch-finally), Quy tắc 10 (Logic Isolation) và Quy tắc 16
 * @param {Object} handlers - Tập hợp các hàm xử lý hành động
 * @param {Function} [handlers.onClose]
 * @param {Function} [handlers.onPrevious]
 * @param {Function} [handlers.onNext]
 * @param {Function} [handlers.onGetInfo]
 * @param {Function} [handlers.onDelete]
 * @param {Function} [handlers.onToggleFullscreen]
 * @param {Function} [handlers.onRewind5]
 * @param {Function} [handlers.onForward5]
 * @param {Function} [handlers.onTogglePlay]
 */
export function useVideoShortcuts(handlers = {}) {
  const {
    onClose,
    onPrevious,
    onNext,
    onGetInfo,
    onDelete,
    onToggleFullscreen,
    onRewind5,
    onForward5,
    onTogglePlay,
    onToggleMute,
  } = handlers;

  useEffect(() => {
    const handleKeyDown = (e) => {
      try {
        dispatchVideoKeyboardShortcut(e, {
          onClose,
          onPrevious,
          onNext,
          onGetInfo,
          onDelete,
          onToggleFullscreen,
          onRewind5,
          onForward5,
          onTogglePlay,
          onToggleMute,
        });
      } catch (err) {
        console.error('[useVideoShortcuts] Error handling keydown event:', err);
      } finally {
        // Hoàn tất xử lý keydown
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [
    onClose,
    onPrevious,
    onNext,
    onGetInfo,
    onDelete,
    onToggleFullscreen,
    onRewind5,
    onForward5,
    onTogglePlay,
    onToggleMute,
  ]);
}

export default useVideoShortcuts;
