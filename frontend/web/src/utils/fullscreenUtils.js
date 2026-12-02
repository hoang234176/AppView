/**
 * Fullscreen Utilities
 * Cung cấp các hàm điều khiển toàn màn hình cho trình xem đa phương tiện (Ảnh & Video).
 * Tuân thủ Quy tắc 8 (try...catch...finally), 14 (100% English UI/Errors), 16 (Function Decomposition & Extensibility).
 */

/**
 * Kiểm tra xem trình duyệt hiện có đang ở chế độ Fullscreen hay không
 * @returns {boolean}
 */
export function isFullscreen() {
  try {
    return Boolean(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement
    );
  } catch {
    return false;
  }
}

/**
 * Yêu cầu đưa một phần tử DOM vào chế độ toàn màn hình
 * @param {HTMLElement} [element]
 * @returns {Promise<boolean>}
 */
export async function requestElementFullscreen(element = document.documentElement) {
  try {
    if (!element) return false;

    if (element.requestFullscreen) {
      await element.requestFullscreen();
      return true;
    }
    if (element.webkitRequestFullscreen) {
      await element.webkitRequestFullscreen();
      return true;
    }
    if (element.msRequestFullscreen) {
      await element.msRequestFullscreen();
      return true;
    }
    return false;
  } catch (error) {
    console.error('Failed to request fullscreen:', error);
    return false;
  }
}

/**
 * Thoát khỏi chế độ toàn màn hình
 * @returns {Promise<boolean>}
 */
export async function exitElementFullscreen() {
  try {
    if (!isFullscreen()) return true;

    if (document.exitFullscreen) {
      await document.exitFullscreen();
      return true;
    }
    if (document.webkitExitFullscreen) {
      await document.webkitExitFullscreen();
      return true;
    }
    if (document.msExitFullscreen) {
      await document.msExitFullscreen();
      return true;
    }
    return false;
  } catch (error) {
    console.error('Failed to exit fullscreen:', error);
    return false;
  }
}

/**
 * Chuyển đổi trạng thái toàn màn hình chuyên biệt cho Trình xem Ảnh (Photo Viewer)
 * @param {HTMLElement} [targetElement]
 * @returns {Promise<boolean>}
 */
export async function togglePhotoFullscreen(targetElement = document.documentElement) {
  try {
    if (isFullscreen()) {
      return await exitElementFullscreen();
    }
    return await requestElementFullscreen(targetElement);
  } catch (error) {
    console.error('Photo fullscreen toggle failed:', error);
    return false;
  }
}

/**
 * Chuyển đổi trạng thái toàn màn hình chuyên biệt cho Trình xem Video (Video Viewer)
 * @param {HTMLElement} [targetElement]
 * @returns {Promise<boolean>}
 */
export async function toggleVideoFullscreen(targetElement = document.documentElement) {
  try {
    if (isFullscreen()) {
      return await exitElementFullscreen();
    }
    return await requestElementFullscreen(targetElement);
  } catch (error) {
    console.error('Video fullscreen toggle failed:', error);
    return false;
  }
}
