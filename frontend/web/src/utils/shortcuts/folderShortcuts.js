/**
 * Tiện ích quản lý tương tác và phím tắt dành riêng cho THƯ MỤC (Folder Shortcuts & Actions)
 * Tách biệt rõ ràng với Picture và Video để mã nguồn dễ bảo trì và mở rộng độc lập.
 * Tuân thủ Quy tắc 8 (try-catch-finally) và bảo toàn tính toàn vẹn hệ thống.
 */

/**
 * Thực hiện hành động sao chép nhiều thư mục
 * Gán danh sách thư mục vào bộ nhớ tạm của ứng dụng và ghi toàn bộ đường dẫn vào Clipboard hệ thống
 * @param {Object} params
 * @param {Array} params.folders - Danh sách các đối tượng thư mục cần sao chép
 * @param {Function} params.copyFolders - Hàm copyFolders từ useLayout()
 * @returns {boolean} true nếu sao chép thành công
 */
export function copyMultipleFolders({ folders, copyFolders }) {
  try {
    if (!Array.isArray(folders) || folders.length === 0) {
      return false;
    }

    // Chỉ lọc các mục có kiểu là folder
    const validFolders = folders.filter((f) => !f.type || f.type === 'folder');
    if (validFolders.length === 0) return false;

    if (copyFolders && typeof copyFolders === 'function') {
      copyFolders(validFolders);
    }

    // Ghi toàn bộ đường dẫn của các thư mục vào Clipboard hệ thống
    const pathsText = validFolders.map((f) => f.path).filter(Boolean).join('\n');
    if (pathsText && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(pathsText).catch((err) => {
        console.warn('[folderShortcuts] Failed to write folder paths to clipboard:', err);
      });
    }

    return true;
  } catch (err) {
    console.error('[folderShortcuts] Error in copyMultipleFolders:', err);
    return false;
  } finally {
    // Hoàn tất chu kỳ copyMultipleFolders
  }
}

/**
 * Thực hiện hành động dán nhiều thư mục vào thư mục đích
 * Tuân thủ Quy tắc 8 (try-catch-finally)
 * @param {Object} params
 * @param {Function} params.handlePaste - Hàm handlePaste từ usePasteItem()
 * @param {string} params.activeDrive - Ổ đĩa đích
 * @param {string} params.currentPath - Đường dẫn thư mục đích
 * @returns {Promise<boolean>} true nếu dán thành công
 */
export async function pasteMultipleFolders({ handlePaste, activeDrive, currentPath }) {
  try {
    if (!handlePaste || typeof handlePaste !== 'function') {
      return false;
    }
    const result = await handlePaste(activeDrive, currentPath);
    return Boolean(result);
  } catch (err) {
    console.error('[folderShortcuts] Error in pasteMultipleFolders:', err);
    return false;
  } finally {
    // Hoàn tất chu kỳ dán nhiều thư mục
  }
}

