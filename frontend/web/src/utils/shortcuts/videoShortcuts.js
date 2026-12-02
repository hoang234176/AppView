/**
 * Tiện ích quản lý phím tắt và tương tác chuyên biệt cho TRÌNH PHÁT VIDEO (Video Shortcuts)
 * Tách biệt hoàn toàn khỏi Picture và Folder, tuân thủ:
 * - Quy tắc 8: Cấu trúc try...catch...finally đầy đủ cho mọi hàm
 * - Quy tắc 14: 100% English UI log/comments
 * - Quy tắc 16: Phân rã hàm nhỏ chuyên biệt, Single Responsibility
 */

/**
 * Kiểm tra xem phím có phải là lệnh đóng Video Viewer (Escape)
 * @param {KeyboardEvent} e
 * @returns {boolean}
 */
export function isCloseVideoShortcut(e) {
  try {
    return Boolean(e && e.key === 'Escape');
  } catch (err) {
    console.error('[videoShortcuts] Error checking isCloseVideoShortcut:', err);
    return false;
  } finally {
    // Hoàn tất kiểm tra isCloseVideoShortcut
  }
}

/**
 * Kiểm tra xem phím có phải là lệnh chuyển đổi toàn màn hình (f / F)
 * @param {KeyboardEvent} e
 * @returns {boolean}
 */
export function isToggleFullscreenShortcut(e) {
  try {
    return Boolean(e && (e.key === 'f' || e.key === 'F'));
  } catch (err) {
    console.error('[videoShortcuts] Error checking isToggleFullscreenShortcut:', err);
    return false;
  } finally {
    // Hoàn tất kiểm tra isToggleFullscreenShortcut
  }
}

/**
 * Kiểm tra xem phím có phải là lệnh Play / Pause (Space / k / K)
 * @param {KeyboardEvent} e
 * @returns {boolean}
 */
export function isTogglePlayShortcut(e) {
  try {
    return Boolean(e && (e.code === 'Space' || e.key === ' ' || e.key === 'k' || e.key === 'K'));
  } catch (err) {
    console.error('[videoShortcuts] Error checking isTogglePlayShortcut:', err);
    return false;
  } finally {
    // Hoàn tất kiểm tra isTogglePlayShortcut
  }
}

/**
 * Kiểm tra xem phím có phải là lệnh chuyển video trước đó (ArrowUp)
 * @param {KeyboardEvent} e
 * @returns {boolean}
 */
export function isPreviousVideoShortcut(e) {
  try {
    return Boolean(e && e.key === 'ArrowUp');
  } catch (err) {
    console.error('[videoShortcuts] Error checking isPreviousVideoShortcut:', err);
    return false;
  } finally {
    // Hoàn tất kiểm tra isPreviousVideoShortcut
  }
}

/**
 * Kiểm tra xem phím có phải là lệnh chuyển video kế tiếp (ArrowDown)
 * @param {KeyboardEvent} e
 * @returns {boolean}
 */
export function isNextVideoShortcut(e) {
  try {
    return Boolean(e && e.key === 'ArrowDown');
  } catch (err) {
    console.error('[videoShortcuts] Error checking isNextVideoShortcut:', err);
    return false;
  } finally {
    // Hoàn tất kiểm tra isNextVideoShortcut
  }
}

/**
 * Kiểm tra xem phím có phải là lệnh tua lùi 5 giây (ArrowLeft / <)
 * @param {KeyboardEvent} e
 * @returns {boolean}
 */
export function isRewind5Shortcut(e) {
  try {
    return Boolean(e && (e.key === 'ArrowLeft' || e.key === '<'));
  } catch (err) {
    console.error('[videoShortcuts] Error checking isRewind5Shortcut:', err);
    return false;
  } finally {
    // Hoàn tất kiểm tra isRewind5Shortcut
  }
}

/**
 * Kiểm tra xem phím có phải là lệnh tua tới 5 giây (ArrowRight / >)
 * @param {KeyboardEvent} e
 * @returns {boolean}
 */
export function isForward5Shortcut(e) {
  try {
    return Boolean(e && (e.key === 'ArrowRight' || e.key === '>'));
  } catch (err) {
    console.error('[videoShortcuts] Error checking isForward5Shortcut:', err);
    return false;
  } finally {
    // Hoàn tất kiểm tra isForward5Shortcut
  }
}

/**
 * Kiểm tra xem phím có phải là tổ hợp mở thông tin Get Info (Cmd + I / Ctrl + I)
 * @param {KeyboardEvent} e
 * @returns {boolean}
 */
export function isGetInfoShortcut(e) {
  try {
    return Boolean(e && (e.metaKey || e.ctrlKey) && e.key?.toLowerCase() === 'i');
  } catch (err) {
    console.error('[videoShortcuts] Error checking isGetInfoShortcut:', err);
    return false;
  } finally {
    // Hoàn tất kiểm tra isGetInfoShortcut
  }
}

/**
 * Kiểm tra xem phím có phải là lệnh tắt/bật âm thanh Mute (m / M)
 * @param {KeyboardEvent} e
 * @returns {boolean}
 */
export function isToggleMuteShortcut(e) {
  try {
    return Boolean(e && (e.key === 'm' || e.key === 'M'));
  } catch (err) {
    console.error('[videoShortcuts] Error checking isToggleMuteShortcut:', err);
    return false;
  } finally {
    // Hoàn tất kiểm tra isToggleMuteShortcut
  }
}

/**
 * Kiểm tra xem phím có phải là lệnh xóa video (Backspace / Delete)
 * @param {KeyboardEvent} e
 * @returns {boolean}
 */
export function isDeleteVideoShortcut(e) {
  try {
    return Boolean(e && (e.key === 'Backspace' || e.key === 'Delete'));
  } catch (err) {
    console.error('[videoShortcuts] Error checking isDeleteVideoShortcut:', err);
    return false;
  } finally {
    // Hoàn tất kiểm tra isDeleteVideoShortcut
  }
}

/**
 * Điều phối tập trung toàn bộ phím tắt cho Video Viewer
 * Tự động chặn sự kiện mặc định (preventDefault / stopPropagation) và kích hoạt handler tương ứng
 * @param {KeyboardEvent} e - Sự kiện bàn phím
 * @param {{
 *   onClose?: () => void,
 *   onToggleFullscreen?: () => void,
 *   onTogglePlay?: () => void,
 *   onPrevious?: () => void,
 *   onNext?: () => void,
 *   onRewind5?: () => void,
 *   onForward5?: () => void,
 *   onGetInfo?: () => void,
 *   onDelete?: () => void
 * }} handlers - Tập hợp các hàm xử lý hành động
 * @returns {boolean} true nếu có phím tắt được xử lý thành công
 */
export function dispatchVideoKeyboardShortcut(e, handlers = {}) {
  try {
    if (!e) return false;

    if (isCloseVideoShortcut(e)) {
      e.preventDefault();
      e.stopPropagation();
      handlers.onClose?.();
      return true;
    }

    if (isToggleFullscreenShortcut(e)) {
      e.preventDefault();
      e.stopPropagation();
      handlers.onToggleFullscreen?.();
      return true;
    }

    if (isTogglePlayShortcut(e)) {
      e.preventDefault();
      e.stopPropagation();
      handlers.onTogglePlay?.();
      return true;
    }

    if (isToggleMuteShortcut(e)) {
      e.preventDefault();
      e.stopPropagation();
      handlers.onToggleMute?.();
      return true;
    }

    if (isPreviousVideoShortcut(e)) {
      e.preventDefault();
      e.stopPropagation();
      handlers.onPrevious?.();
      return true;
    }

    if (isNextVideoShortcut(e)) {
      e.preventDefault();
      e.stopPropagation();
      handlers.onNext?.();
      return true;
    }

    if (isRewind5Shortcut(e)) {
      e.preventDefault();
      e.stopPropagation();
      handlers.onRewind5?.();
      return true;
    }

    if (isForward5Shortcut(e)) {
      e.preventDefault();
      e.stopPropagation();
      handlers.onForward5?.();
      return true;
    }

    if (isGetInfoShortcut(e)) {
      e.preventDefault();
      e.stopPropagation();
      handlers.onGetInfo?.();
      return true;
    }

    if (isDeleteVideoShortcut(e)) {
      e.preventDefault();
      e.stopPropagation();
      handlers.onDelete?.();
      return true;
    }

    return false;
  } catch (err) {
    console.error('[videoShortcuts] Error in dispatchVideoKeyboardShortcut:', err);
    return false;
  } finally {
    // Hoàn tất chu kỳ dispatchVideoKeyboardShortcut
  }
}
