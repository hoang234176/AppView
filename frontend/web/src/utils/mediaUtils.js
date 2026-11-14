/**
 * Media & Path Utilities
 * Module xử lý chuẩn hóa đường dẫn, URL và tên hiển thị cho Thư mục, Hình ảnh và Video.
 * Tuân thủ Quy tắc 8 (try...catch...finally), 13 (Zero Dead-Code & Modularity), 14 (100% English errors) và 16 (Function Decomposition).
 */

/**
 * Kiểm tra xem một phân đoạn đường dẫn đã được mã hóa phần trăm (Percent-encoded) hay chưa
 * @param {string} segment
 * @returns {boolean}
 */
export function isPathSegmentEncoded(segment) {
  if (!segment || typeof segment !== 'string') return false;
  try {
    return segment !== decodeURIComponent(segment);
  } catch {
    return false;
  }
}

/**
 * Mã hóa an toàn một phân đoạn đường dẫn (Safe Path Segment Encoding)
 * Chống lỗi double-encoding (không bị biến %20 thành %2520)
 * Xử lý an toàn các ký tự đặc biệt: #, ?, %, +, &, khoảng trắng, emoji, tiếng Trung, Nhật, Hàn (CJK)
 * @param {string} segment - Phân đoạn cần mã hóa
 * @returns {string} Phân đoạn đã được mã hóa an toàn
 */
export function encodeSafePathSegment(segment) {
  if (!segment || typeof segment !== 'string') return '';
  try {
    // Nếu chuỗi đã được mã hóa trước đó, decode trước để đưa về chuỗi gốc tránh double-encoding
    const decoded = decodeURIComponent(segment);
    return encodeURIComponent(decoded);
  } catch {
    // Trường hợp chuỗi chứa ký tự % trần không tạo thành percent-encoding hợp lệ (vd: "50%_off.jpg")
    return encodeURIComponent(segment);
  }
}

/**
 * Chuẩn hóa và mã hóa an toàn toàn bộ đường dẫn tương đối nhiều cấp
 * Áp dụng đồng bộ cho cả Thư mục (Folders), Hình ảnh (Pictures) và Video (Videos)
 * @param {string} fullPath - Đường dẫn tương đối (vd: "photos/du lịch #1/hải tặc.jpg")
 * @returns {string} Đường dẫn đã được mã hóa từng phân đoạn, giữ nguyên các dấu phân cách "/"
 */
export function encodeSafePath(fullPath) {
  if (!fullPath || typeof fullPath !== 'string') return '';
  const clean = fullPath.trim();
  const startsWithSlash = clean.startsWith('/');
  const endsWithSlash = clean.endsWith('/') && clean.length > 1;

  const segments = clean.split('/').filter(Boolean);
  const encodedSegments = segments.map((seg) => encodeSafePathSegment(seg));
  const joined = encodedSegments.join('/');

  const prefix = startsWithSlash ? '/' : '';
  const suffix = endsWithSlash ? '/' : '';
  return `${prefix}${joined}${suffix}`;
}

/**
 * Chuẩn hóa an toàn URL tài nguyên Media (Ảnh gốc, Video gốc, Thumbnail ảnh, Poster video, Folder previews)
 * Đảm bảo ký tự "#", "?", khoảng trắng hoặc tiếng Trung/Nhật không làm gãy HTTP Request hoặc mất fragment
 * @param {string} rawUrl - URL thô hoặc đường dẫn tương đối
 * @returns {string} URL đã được chuẩn hóa an toàn
 */
export function sanitizeMediaUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';

  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  try {
    // Phân tách protocol/origin (nếu là full URL http://... hoặc https://...)
    let origin = '';
    let pathAndQuery = trimmed;

    const protocolMatch = trimmed.match(/^([a-z]+:\/\/[^/]+)(.*)$/i);
    if (protocolMatch) {
      origin = protocolMatch[1];
      pathAndQuery = protocolMatch[2] || '/';
    }

    // Tách riêng query string hợp lệ (nếu có dấu ? đầu tiên)
    let pathname = pathAndQuery;
    let queryString = '';

    const queryIndex = pathAndQuery.indexOf('?');
    if (queryIndex !== -1) {
      pathname = pathAndQuery.slice(0, queryIndex);
      queryString = pathAndQuery.slice(queryIndex);
    }

    const encodedPath = encodeSafePath(pathname);
    return `${origin}${encodedPath}${queryString}`;
  } catch (err) {
    console.error('[sanitizeMediaUrl] Error sanitizing media URL:', err);
    return trimmed;
  }
}

/**
 * Định dạng tên hiển thị thu gọn trên thẻ Card (macOS Finder Icon View style)
 * Hỗ trợ Unicode an toàn (Array.from) chống lỗi đứt gãy surrogate pairs đối với tiếng Trung, Nhật, Hàn và Emoji
 * @param {string} name - Tên tệp hoặc tên thư mục gốc
 * @param {boolean} isFolder - Cờ xác định có phải thư mục hay không
 * @param {number} maxBaseLen - Độ dài tối đa phần thân tên trước khi thêm "...."
 * @returns {string} Tên đã được định dạng hiển thị
 */
export function formatMediaDisplayName(name, isFolder = false, maxBaseLen = 10) {
  if (!name || typeof name !== 'string') return '';
  if (isFolder) return name;

  const lastDotIdx = name.lastIndexOf('.');
  if (lastDotIdx > 0 && lastDotIdx < name.length - 1) {
    const ext = name.slice(lastDotIdx);
    const base = name.slice(0, lastDotIdx);

    // Sử dụng Array.from để đếm và cắt chính xác theo Unicode code points / graphemes
    const baseChars = Array.from(base);
    if (baseChars.length > maxBaseLen) {
      return `${baseChars.slice(0, maxBaseLen).join('')}...${ext}`;
    }
  }

  return name;
}

/**
 * Kiểm tra tính hợp lệ của tên Thư mục hoặc Tệp tin khi Tạo mới hoặc Đổi tên
 * Chặn 9 ký tự cấm hệ điều hành (\ / : * ? " < > |), cho phép đầy đủ tiếng Trung, Nhật, Hàn, Unicode, dấu cách, #, @, _, -, [, ]
 * @param {string} name - Tên cần kiểm tra
 * @param {string} [itemType='Item'] - Nhãn loại tệp tin ('Folder' | 'Picture' | 'Video' | 'File')
 * @returns {{ valid: boolean, error?: string, trimmed: string }}
 */
export function validateFileSystemName(name, itemType = 'Item') {
  const trimmed = String(name || '').trim();
  if (!trimmed) {
    return { valid: false, error: `${itemType} name cannot be empty.`, trimmed: '' };
  }
  if (/[\\/:*?"<>|]/.test(trimmed)) {
    return {
      valid: false,
      error: `${itemType} name cannot contain characters \\ / : * ? " < > |`,
      trimmed,
    };
  }
  return { valid: true, error: null, trimmed };
}
