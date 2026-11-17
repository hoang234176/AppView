/**
 * Tiện ích quản lý các phím tắt hệ thống trên giao diện AppView
 * Bao gồm các nhóm:
 *  1. Hỗ trợ & Kiểm tra bypass chung (Common Helpers)
 *  2. Phím tắt Vùng chọn (Selection Shortcuts: Select All)
 *  3. Phím tắt Tương tác file đơn (Single File Interaction Shortcuts: Copy, Cut, Paste đơn lẻ)
 *
 * Tuân thủ Quy tắc 8 (try-catch-finally) và bảo toàn tính toàn vẹn hệ thống.
 */

/* ==========================================================================
   1. HỖ TRỢ & ĐIỀU KIỆN KÍCH HOẠT PHÍM TẮT CHUNG (COMMON HELPERS)
   ========================================================================== */

/**
 * Kiểm tra xem phím tắt có nên bị bỏ qua không (đang gõ văn bản hoặc đang mở Modal hội thoại)
 * @param {KeyboardEvent} e - Sự kiện bàn phím
 * @returns {boolean} true nếu cần bỏ qua phím tắt
 */
export function shouldBypassShortcut(e) {
  try {
    const target = e?.target;

    // Bỏ qua nếu đang nhập liệu trong ô input, textarea hoặc phần tử contentEditable
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return true;
    }

    // Bỏ qua nếu có bất kỳ modal nào đang mở trên giao diện
    if (typeof document !== 'undefined') {
      const activeModal = document.querySelector('[aria-modal="true"], [class*="-backdrop"]');
      if (activeModal) {
        return true;
      }
    }

    return false;
  } catch (err) {
    console.error('[selectionShortcuts] Error checking bypass shortcut:', err);
    return false;
  } finally {
    // Hoàn tất kiểm tra shouldBypassShortcut
  }
}

/* ==========================================================================
   2. NHÓM PHÍM TẮT VÙNG CHỌN (SELECTION SHORTCUTS)
   ========================================================================== */

/**
 * Kiểm tra sự kiện bàn phím có phải là tổ hợp phím Chọn tất cả (Cmd + A trên Mac / Ctrl + A trên Windows)
 * @param {KeyboardEvent} e - Sự kiện bàn phím
 * @returns {boolean} true nếu là Cmd+A hoặc Ctrl+A
 */
export function isSelectAllShortcut(e) {
  try {
    if (!e) return false;
    return Boolean((e.metaKey || e.ctrlKey) && e.key?.toLowerCase() === 'a');
  } catch (err) {
    console.error('[selectionShortcuts] Error checking isSelectAllShortcut:', err);
    return false;
  } finally {
    // Hoàn tất kiểm tra isSelectAllShortcut
  }
}

/**
 * Thực hiện hành động chọn tất cả các mục hiện có trong danh sách hiển thị
 * @param {Array} displayItems - Mảng các mục đang hiển thị trên giao diện
 * @param {Function} onSelect - Hàm callback cập nhật Set các itemKey được chọn
 */
export function selectAllItems(displayItems, onSelect) {
  try {
    if (!Array.isArray(displayItems) || displayItems.length === 0 || typeof onSelect !== 'function') {
      return;
    }

    const allKeys = new Set(displayItems.map((item) => item?.itemKey).filter(Boolean));
    onSelect(allKeys);
  } catch (err) {
    console.error('[selectionShortcuts] Error in selectAllItems:', err);
  } finally {
    // Hoàn tất chu kỳ selectAllItems
  }
}

/* ==========================================================================
   3. NHÓM PHÍM TẮT TƯƠNG TÁC FILE ĐƠN (SINGLE FILE INTERACTION)
   Áp dụng thao tác sao chép / cắt / dán cho mục đơn lẻ
   ========================================================================== */

/**
 * Kiểm tra sự kiện bàn phím có phải là tổ hợp phím Sao chép (Cmd + C trên Mac / Ctrl + C trên Windows)
 * @param {KeyboardEvent} e - Sự kiện bàn phím
 * @returns {boolean} true nếu là Cmd+C hoặc Ctrl+C
 */
export function isCopyShortcut(e) {
  try {
    if (!e) return false;
    return Boolean((e.metaKey || e.ctrlKey) && e.key?.toLowerCase() === 'c');
  } catch (err) {
    console.error('[selectionShortcuts] Error checking isCopyShortcut:', err);
    return false;
  } finally {
    // Hoàn tất kiểm tra isCopyShortcut
  }
}

/**
 * Thực hiện hành động sao chép file/thư mục đơn lẻ
 * Gán mục vào bộ nhớ tạm của ứng dụng để sẵn sàng dán, đồng thời ghi đường dẫn vào Clipboard hệ thống
 * @param {Object} params
 * @param {Set} params.selectedKeys - Tập hợp itemKey của các mục đang chọn
 * @param {Array} params.displayItems - Mảng các mục đang hiển thị trên giao diện
 * @param {Function} params.copyItem - Hàm copyItem từ useLayout()
 * @returns {boolean} true nếu sao chép thành công
 */
export function copySingleItem({ selectedKeys, displayItems, copyItem }) {
  try {
    if (!selectedKeys || selectedKeys.size === 0 || !Array.isArray(displayItems)) {
      return false;
    }

    const selectedItems = displayItems.filter((item) => selectedKeys.has(item?.itemKey));
    if (selectedItems.length === 0) return false;

    // Gán mục đầu tiên vào bộ nhớ tạm của AppView (tương tác file đơn)
    const primaryItem = selectedItems[0];
    if (copyItem && typeof copyItem === 'function') {
      copyItem(primaryItem);
    }

    // Ghi đường dẫn của mục vào Clipboard hệ thống
    const pathsText = selectedItems.map((item) => item?.path).filter(Boolean).join('\n');
    if (pathsText && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(pathsText).catch((err) => {
        console.warn('[selectionShortcuts] Failed to write path to clipboard:', err);
      });
    }

    return true;
  } catch (err) {
    console.error('[selectionShortcuts] Error in copySingleItem:', err);
    return false;
  } finally {
    // Hoàn tất chu kỳ sao chép file/thư mục đơn lẻ
  }
}

/**
 * Alias tương thích ngược
 */
export const copySelectedItems = copySingleItem;

/**
 * Thực hiện hành động sao chép nhiều mục (hỗ trợ cả Thư mục, Hình ảnh, Video)
 * Tuân thủ Quy tắc 8 (try-catch-finally) và Quy tắc 16 (Function Decomposition & Extensibility)
 * @param {Object} params
 * @param {Array} params.items - Danh sách các mục cần sao chép
 * @param {Function} params.copyItems - Hàm copyItems từ useLayout()
 * @returns {boolean} true nếu sao chép thành công
 */
export function copyMultipleItems({ items, copyItems }) {
  try {
    if (!Array.isArray(items) || items.length === 0) return false;

    if (copyItems && typeof copyItems === 'function') {
      copyItems(items);
    }

    const pathsText = items.map((it) => it.path).filter(Boolean).join('\n');
    if (pathsText && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(pathsText).catch((err) => {
        console.warn('[selectionShortcuts] Failed to write paths to clipboard:', err);
      });
    }

    return true;
  } catch (err) {
    console.error('[selectionShortcuts] Error in copyMultipleItems:', err);
    return false;
  } finally {
    // Hoàn tất chu kỳ sao chép nhiều mục
  }
}

/**
 * Kiểm tra sự kiện bàn phím có phải là tổ hợp phím Cắt (Cmd + X trên Mac / Ctrl + X trên Windows)
 * @param {KeyboardEvent} e - Sự kiện bàn phím
 * @returns {boolean} true nếu là Cmd+X hoặc Ctrl+X
 */
export function isCutShortcut(e) {
  try {
    if (!e) return false;
    return Boolean((e.metaKey || e.ctrlKey) && e.key?.toLowerCase() === 'x');
  } catch (err) {
    console.error('[selectionShortcuts] Error checking isCutShortcut:', err);
    return false;
  } finally {
    // Hoàn tất kiểm tra isCutShortcut
  }
}

/**
 * Thực hiện hành động cắt file/thư mục đơn lẻ
 * Gán mục vào bộ nhớ tạm với mode 'cut' để sẵn sàng di chuyển, đồng thời ghi đường dẫn vào Clipboard hệ thống
 * @param {Object} params
 * @param {Set} params.selectedKeys - Tập hợp itemKey của các mục đang chọn
 * @param {Array} params.displayItems - Mảng các mục đang hiển thị trên giao diện
 * @param {Function} params.cutItem - Hàm cutItem từ useLayout()
 * @returns {boolean} true nếu cắt thành công
 */
export function cutSingleItem({ selectedKeys, displayItems, cutItem }) {
  try {
    if (!selectedKeys || selectedKeys.size === 0 || !Array.isArray(displayItems)) {
      return false;
    }

    const selectedItems = displayItems.filter((item) => selectedKeys.has(item?.itemKey));
    if (selectedItems.length === 0) return false;

    // Gán mục đầu tiên vào bộ nhớ tạm của AppView với chế độ cut (tương tác file đơn)
    const primaryItem = selectedItems[0];
    if (cutItem && typeof cutItem === 'function') {
      cutItem(primaryItem);
    }

    // Ghi đường dẫn của mục vào Clipboard hệ thống
    const pathsText = selectedItems.map((item) => item?.path).filter(Boolean).join('\n');
    if (pathsText && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(pathsText).catch((err) => {
        console.warn('[selectionShortcuts] Failed to write path to clipboard:', err);
      });
    }

    return true;
  } catch (err) {
    console.error('[selectionShortcuts] Error in cutSingleItem:', err);
    return false;
  } finally {
    // Hoàn tất chu kỳ cắt file/thư mục đơn lẻ
  }
}

/**
 * Alias tương thích ngược
 */
export const cutSelectedItems = cutSingleItem;

/**
 * Thực hiện hành động cắt nhiều mục (hỗ trợ cả Thư mục, Hình ảnh, Video)
 * Tuân thủ Quy tắc 8 (try-catch-finally) và Quy tắc 16 (Function Decomposition & Extensibility)
 * @param {Object} params
 * @param {Set} [params.selectedKeys] - Tập hợp itemKey của các mục đang chọn
 * @param {Array} [params.displayItems] - Mảng các mục đang hiển thị trên giao diện
 * @param {Array} [params.items] - Hoặc truyền trực tiếp mảng các mục cần cắt
 * @param {Function} params.cutItems - Hàm cutItems từ useLayout()
 * @returns {boolean} true nếu cắt thành công
 */
export function cutMultipleItems({ selectedKeys, displayItems, items, cutItems }) {
  try {
    const targetItems = Array.isArray(items) && items.length > 0
      ? items
      : (Array.isArray(displayItems) && selectedKeys
        ? displayItems.filter((item) => selectedKeys.has(item?.itemKey))
        : []);

    if (targetItems.length === 0) return false;

    if (cutItems && typeof cutItems === 'function') {
      cutItems(targetItems);
    }

    const pathsText = targetItems.map((it) => it?.path).filter(Boolean).join('\n');
    if (pathsText && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(pathsText).catch((err) => {
        console.warn('[selectionShortcuts] Failed to write paths to clipboard:', err);
      });
    }

    return true;
  } catch (err) {
    console.error('[selectionShortcuts] Error in cutMultipleItems:', err);
    return false;
  } finally {
    // Hoàn tất chu kỳ cắt nhiều mục
  }
}

/**
 * Thực hiện hành động dán mục đơn lẻ vào thư mục đích
 * Tuân thủ Quy tắc 8 (try-catch-finally)
 * @param {Object} params
 * @param {Function} params.handlePaste - Hàm handlePaste từ usePasteItem()
 * @param {string} params.activeDrive - Ổ đĩa đích
 * @param {string} params.currentPath - Đường dẫn thư mục đích
 * @returns {Promise<boolean>} true nếu dán thành công
 */
export async function pasteSingleItem({ handlePaste, activeDrive, currentPath }) {
  try {
    if (!handlePaste || typeof handlePaste !== 'function') {
      return false;
    }
    const result = await handlePaste(activeDrive, currentPath);
    return Boolean(result);
  } catch (err) {
    console.error('[selectionShortcuts] Error in pasteSingleItem:', err);
    return false;
  } finally {
    // Hoàn tất chu kỳ dán mục đơn lẻ
  }
}


/**
 * Kiểm tra sự kiện bàn phím có phải là tổ hợp phím Dán (Cmd + V trên Mac / Ctrl + V trên Windows)
 * @param {KeyboardEvent} e - Sự kiện bàn phím
 * @returns {boolean} true nếu là Cmd+V hoặc Ctrl+V
 */
export function isPasteShortcut(e) {
  try {
    if (!e) return false;
    return Boolean((e.metaKey || e.ctrlKey) && e.key?.toLowerCase() === 'v');
  } catch (err) {
    console.error('[selectionShortcuts] Error checking isPasteShortcut:', err);
    return false;
  } finally {
    // Hoàn tất kiểm tra isPasteShortcut
  }
}

/**
 * Cập nhật tập hợp các mục được chọn khi click chuột (hỗ trợ Cmd/Ctrl để chọn/hủy chọn nhiều mục)
 * Tuân thủ Quy tắc 8 (try-catch-finally) và Quy tắc 16 (Function Decomposition & Extensibility)
 * @param {Set<string>} prevKeys - Tập hợp các itemKey đang chọn
 * @param {string} itemKey - itemKey của mục vừa click
 * @param {boolean} isToggle - true nếu giữ phím Cmd (Mac) hoặc Ctrl (Windows)
 * @returns {Set<string>} Tập hợp các itemKey mới
 */
export function resolveItemClickSelection(prevKeys, itemKey, isToggle) {
  try {
    if (!itemKey) {
      return prevKeys || new Set();
    }

    if (isToggle) {
      const next = new Set(prevKeys);
      if (next.has(itemKey)) {
        next.delete(itemKey);
      } else {
        next.add(itemKey);
      }
      return next;
    }

    return new Set([itemKey]);
  } catch (err) {
    console.error('[selectionShortcuts] Error in resolveItemClickSelection:', err);
    return prevKeys || new Set();
  } finally {
    // Hoàn tất cập nhật selection khi click
  }
}
