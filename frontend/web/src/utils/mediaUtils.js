import { isMatchingDriveEvent } from '../services/folderService';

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

    // Tự động chuyển đổi host cục bộ (127.0.0.1 / localhost) sang hostname của thiết bị truy cập mạng LAN
    if (origin && typeof window !== 'undefined') {
      const currentHost = window.location?.hostname;
      if (currentHost && currentHost !== 'localhost' && currentHost !== '127.0.0.1') {
        origin = origin.replace(/:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i, (match, host, port) => {
          return `://${currentHost}${port || ''}`;
        });
      }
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

let textMeasurementCanvas = null;

/**
 * Đo bề rộng thực tế của chuỗi văn bản theo font chữ (sử dụng Canvas 2D)
 * @param {string} text - Chuỗi văn bản cần đo
 * @param {string} [font] - Chuỗi định dạng CSS font
 * @returns {number} Bề rộng tính bằng pixel
 */
export function measureTextWidth(text, font = '500 15px -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif') {
  if (!text) return 0;
  try {
    if (!textMeasurementCanvas && typeof document !== 'undefined') {
      textMeasurementCanvas = document.createElement('canvas');
    }
    if (textMeasurementCanvas) {
      const ctx = textMeasurementCanvas.getContext('2d');
      if (ctx) {
        ctx.font = font;
        return ctx.measureText(text).width;
      }
    }
  } catch {
    // Dự phòng khi môi trường không có Canvas
  }
  return text.length * 9;
}

/**
 * Rút gọn tên tệp ở giữa CHỈ KHI bề rộng thực tế của tên vượt quá giới hạn chiều rộng khả dụng (ví dụ 35% chiều ngang màn hình)
 * Cấu trúc: <khúc đầu>...<4 ký tự cuối>.<đuôi tệp>
 * @param {string} name - Tên tệp tin đầy đủ
 * @param {number} maxWidthPx - Chiều rộng tối đa khả dụng tính bằng pixel
 * @param {string} [font] - Font chữ sử dụng để đo lường
 * @param {number} [tailLength=4] - Số ký tự giữ lại ở cuối phần thân tên (mặc định là 4)
 * @returns {string} Tên gốc nếu vừa vặn trong maxWidthPx, hoặc tên đã rút gọn ở giữa nếu vượt quá
 */
export function truncateMiddleToFit(
  name,
  maxWidthPx,
  font = '500 15px -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif',
  tailLength = 4
) {
  if (!name || typeof name !== 'string') return '';
  if (!maxWidthPx || maxWidthPx <= 0) return name;

  // 1. Nếu tên ngắn và vừa vặn hoàn toàn trong khoảng cho phép, giữ nguyên 100% tên gốc
  const fullWidth = measureTextWidth(name, font);
  if (fullWidth <= maxWidthPx) {
    return name;
  }

  // 2. Tên vượt quá giới hạn -> Tách phần thân và phần đuôi
  const cleanName = name.trim();
  const lastDotIdx = cleanName.lastIndexOf('.');
  let ext = '';
  let base = cleanName;

  if (lastDotIdx > 0 && lastDotIdx < cleanName.length - 1) {
    ext = cleanName.slice(lastDotIdx);
    base = cleanName.slice(0, lastDotIdx);
  }

  const baseChars = Array.from(base);
  if (baseChars.length <= tailLength) {
    return cleanName;
  }

  const tail = baseChars.slice(-tailLength).join('');
  const suffix = `...${tail}${ext}`;
  const suffixWidth = measureTextWidth(suffix, font);

  // Nếu ngay cả phần đuôi tối thiểu đã vượt quá không gian cho phép
  if (suffixWidth >= maxWidthPx) {
    return suffix;
  }

  // Dùng tìm kiếm nhị phân (Binary Search) để tìm số ký tự đầu tối đa vừa vặn với không gian còn lại
  const remainingBase = baseChars.slice(0, -tailLength);
  let low = 1;
  let high = remainingBase.length;
  let bestHeadLen = 1;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const candidate = remainingBase.slice(0, mid).join('') + suffix;
    if (measureTextWidth(candidate, font) <= maxWidthPx) {
      bestHeadLen = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  const head = remainingBase.slice(0, bestHeadLen).join('');
  return `${head}${suffix}`;
}

/**
 * Tính toán hệ số co giãn (fit scale) khi xoay ảnh để luôn vừa vặn hoàn hảo với khung nhìn container
 * Đảm bảo ảnh đứng khi xoay ngang luôn được mở rộng đúng bằng chiều cao của khung nhìn, không bị thu nhỏ
 * @param {number} containerWidth - Chiều rộng của khung nhìn chứa ảnh
 * @param {number} containerHeight - Chiều cao của khung nhìn chứa ảnh
 * @param {number} imageWidth - Chiều rộng chưa xoay của phần tử ảnh
 * @param {number} imageHeight - Chiều cao chưa xoay của phần tử ảnh
 * @param {number} [rotationDeg=0] - Góc xoay hiện tại theo độ (0, 90, 180, 270, ...)
 * @returns {number} Hệ số phóng đại bù trừ để ảnh fit trọn vẹn khung hình
 */
export function calculateRotatedFitScale(containerWidth, containerHeight, imageWidth, imageHeight, rotationDeg = 0) {
  if (!containerWidth || !containerHeight || !imageWidth || !imageHeight) {
    return 1;
  }

  // Chuẩn hóa góc xoay về khoảng [0, 360)
  const normalizedDeg = Math.abs(rotationDeg) % 360;

  // Khi góc xoay thẳng (0° hoặc 180°), ảnh giữ nguyên tỷ lệ gốc do CSS object-fit đã tự động xử lý
  if (normalizedDeg % 180 === 0) {
    return 1;
  }

  // Khi góc xoay vuông (90° hoặc 270°), chiều rộng và chiều cao bị hoán đổi
  // Cần tính toán hệ số scale để kích thước mới vừa vặn hoàn toàn vào container (không tràn viền và không bị thu nhỏ)
  const scaleX = containerWidth / imageHeight;
  const scaleY = containerHeight / imageWidth;
  const fitScale = Math.min(scaleX, scaleY);

  return Number.isFinite(fitScale) && fitScale > 0 ? Number(fitScale.toFixed(4)) : 1;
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

/**
 * Kiểm tra xem một mục media có khớp với sự kiện xóa tệp/thư mục (WebSocket hoặc CustomEvent) hay không
 * @param {object} item - Mục media cần kiểm tra
 * @param {object} eventData - Dữ liệu sự kiện xóa (file_deleted, items_deleted, folder_deleted)
 * @returns {boolean}
 */
export function isDeletedItemMatch(item, eventData) {
  if (!item || !eventData) return false;

  // Xử lý danh sách tệp xóa hàng loạt dạng đối tượng (items: [...])
  if (Array.isArray(eventData.items)) {
    return eventData.items.some((it) =>
      isDeletedItemMatch(item, { ...it, drive: it.drive || eventData.drive })
    );
  }

  // Xử lý danh sách đường dẫn xóa hàng loạt dạng chuỗi (paths: [...])
  if (Array.isArray(eventData.paths)) {
    return eventData.paths.some((p) =>
      isDeletedItemMatch(item, { path: p, drive: eventData.drive })
    );
  }

  // Kiểm tra ổ đĩa nếu cả hai đều có thông tin drive
  if (eventData.drive && item.drive) {
    if (!isMatchingDriveEvent(eventData.drive, item.drive)) {
      return false;
    }
  }

  const itemPath = String(item.path || '').replace(/^\/+|\/+$/g, '');
  const deletedPath = String(eventData.path || eventData.oldPath || '').replace(/^\/+|\/+$/g, '');

  const itemName = String(item.name || '').trim();
  const deletedName = String(eventData.name || '').trim();

  // Khớp theo itemKey
  if (item.itemKey && eventData.itemKey && item.itemKey === eventData.itemKey) {
    return true;
  }

  // Khớp theo đường dẫn tương đối đầy đủ
  if (itemPath && deletedPath && itemPath === deletedPath) {
    return true;
  }

  // Khớp nếu thư mục cha của ảnh bị xóa (folder_deleted)
  if (eventData.type === 'folder_deleted' && deletedPath && itemPath.startsWith(`${deletedPath}/`)) {
    return true;
  }

  // Khớp theo tên tệp nếu đường dẫn trùng hoặc không có đường dẫn chi tiết
  if (itemName && (deletedName || deletedPath)) {
    const targetName = deletedName || (deletedPath.includes('/') ? deletedPath.split('/').pop() : deletedPath);
    if (itemName === targetName) {
      if (itemPath && deletedPath) {
        return itemPath === deletedPath;
      }
      return true;
    }
  }

  return false;
}

/**
 * Tính toán giới hạn kéo rê (Pan Bounds) cho ảnh khi thu phóng để các cạnh luôn tự động chạm sát mép web
 * Ngăn chặn tuyệt đối việc ảnh bị kéo trôi lơ lửng tạo ra khoảng trống không mong muốn
 * @param {object} params
 * @param {number} params.containerWidth - Chiều rộng của khung nhìn chứa ảnh
 * @param {number} params.containerHeight - Chiều cao của khung nhìn chứa ảnh
 * @param {number} params.imageWidth - Chiều rộng cơ bản (offsetWidth) của phần tử ảnh
 * @param {number} params.imageHeight - Chiều cao cơ bản (offsetHeight) của phần tử ảnh
 * @param {number} [params.rotationDeg] - Góc xoay hiện tại theo độ (0, 90, 180, 270, ...)
 * @param {number} [params.scale] - Tổng hệ số thu phóng (zoomScale * fitScale)
 * @returns {{ maxPanX: number, maxPanY: number }} Giới hạn kéo tối đa theo trục X và Y
 */
export function calculatePanBounds({
  containerWidth,
  containerHeight,
  imageWidth,
  imageHeight,
  rotationDeg = 0,
  scale = 1,
}) {
  if (!containerWidth || !containerHeight || !imageWidth || !imageHeight || scale <= 0) {
    return { maxPanX: 0, maxPanY: 0 };
  }

  // Góc xoay vuông (90° hoặc 270°) hoán đổi chiều dài và chiều rộng hiển thị
  const isSwapped = Math.abs(rotationDeg) % 180 !== 0;
  const visualWidth = (isSwapped ? imageHeight : imageWidth) * scale;
  const visualHeight = (isSwapped ? imageWidth : imageHeight) * scale;

  // Nếu chiều rộng ảnh lớn hơn chiều rộng khung nhìn, cho phép kéo rê để đưa mép về sát lề web
  // Nếu nhỏ hơn hoặc bằng, cố định ở 0 để luôn căn giữa hoàn hảo
  const maxPanX = visualWidth > containerWidth ? (visualWidth - containerWidth) / 2 : 0;
  const maxPanY = visualHeight > containerHeight ? (visualHeight - containerHeight) / 2 : 0;

  return {
    maxPanX: Number(maxPanX.toFixed(2)),
    maxPanY: Number(maxPanY.toFixed(2)),
  };
}

/**
 * Giới hạn tọa độ kéo rê (Pan Offset) trong phạm vi cho phép để ảnh không bị lơ lửng
 * @param {{ x: number, y: number }} panOffset - Tọa độ di chuyển mong muốn
 * @param {{ maxPanX: number, maxPanY: number }} bounds - Giới hạn tối đa tính từ calculatePanBounds
 * @returns {{ x: number, y: number }} Tọa độ đã được kẹp chặt vào phạm vi hợp lệ
 */
export function clampPanOffset(panOffset, bounds) {
  if (!panOffset) return { x: 0, y: 0 };
  const maxPanX = bounds?.maxPanX || 0;
  const maxPanY = bounds?.maxPanY || 0;

  const clampedX = Math.max(-maxPanX, Math.min(maxPanX, panOffset.x || 0));
  const clampedY = Math.max(-maxPanY, Math.min(maxPanY, panOffset.y || 0));

  return {
    x: Number(clampedX.toFixed(2)),
    y: Number(clampedY.toFixed(2)),
  };
}

/**
 * Định dạng số giây thành chuỗi thời gian video chuẩn (mm:ss hoặc hh:mm:ss)
 * Khi thời lượng video >= 1 tiếng (>= 3600 giây), tự động chuyển sang định dạng 3 cụm hh:mm:ss
 * Nếu không có giá trị hoặc chưa tải xong, trả về chuỗi mặc định tương ứng (--:-- hoặc --:--:--)
 * @param {number|null|undefined} seconds - Thời gian hiện tại theo giây
 * @param {number|null|undefined} [referenceDuration] - Tổng thời lượng của video theo giây để xác định định dạng
 * @returns {string} Chuỗi thời gian đã định dạng
 */
export function formatVideoTime(seconds, referenceDuration) {
  const isOverOneHour = (typeof referenceDuration === 'number' && referenceDuration >= 3600) ||
    (typeof seconds === 'number' && seconds >= 3600);

  const fallback = isOverOneHour ? '--:--:--' : '--:--';

  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return fallback;
  }

  const totalSec = Math.floor(seconds);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  const paddedM = String(minutes).padStart(2, '0');
  const paddedS = String(secs).padStart(2, '0');

  if (isOverOneHour || hours > 0) {
    const paddedH = String(hours).padStart(2, '0');
    return `${paddedH}:${paddedM}:${paddedS}`;
  }

  return `${paddedM}:${paddedS}`;
}

/**
 * Tính toán kích thước hiển thị thực tế của video theo chuẩn object-fit: contain
 * Thuần toán học từ metadata videoWidth/videoHeight, triệt tiêu 100% Forced Reflow
 * Tuân thủ Quy tắc 8 (try-catch-finally) và Quy tắc 16 (Function Decomposition)
 * @param {number} containerWidth - Chiều rộng khung chứa
 * @param {number} containerHeight - Chiều cao khung chứa
 * @param {number} videoWidth - Chiều rộng gốc của video
 * @param {number} videoHeight - Chiều cao gốc của video
 * @returns {{ width: number, height: number }} Kích thước hiển thị thực tế
 */
export function calculateContainedVideoDimensions(containerWidth, containerHeight, videoWidth, videoHeight) {
  try {
    if (!containerWidth || !containerHeight || !videoWidth || !videoHeight) {
      return { width: containerWidth || 0, height: containerHeight || 0 };
    }
    const videoRatio = videoWidth / videoHeight;
    const containerRatio = containerWidth / containerHeight;
    if (videoRatio > containerRatio) {
      return {
        width: containerWidth,
        height: containerWidth / videoRatio,
      };
    }
    return {
      width: containerHeight * videoRatio,
      height: containerHeight,
    };
  } catch (err) {
    console.error('[mediaUtils] Error in calculateContainedVideoDimensions:', err);
    return { width: containerWidth || 0, height: containerHeight || 0 };
  } finally {
    // Hoàn tất tính toán contained video dimensions
  }
}

/**
 * Tính toán tỷ lệ co giãn (fitScale) cho video khi bị xoay góc 90° hoặc 270°
 * Tự động tính kích thước render contain và scale để vừa vặn trong khung nhìn
 * @param {number} containerWidth
 * @param {number} containerHeight
 * @param {number} videoWidth
 * @param {number} videoHeight
 * @param {number} rotationDeg
 * @returns {number} Tỷ lệ co giãn tối ưu
 */
export function calculateRotatedVideoScale(containerWidth, containerHeight, videoWidth, videoHeight, rotationDeg = 0) {
  try {
    if (!containerWidth || !containerHeight || !videoWidth || !videoHeight) return 1;
    if (rotationDeg % 180 === 0) return 1;
    const { width: renderedW, height: renderedH } = calculateContainedVideoDimensions(
      containerWidth,
      containerHeight,
      videoWidth,
      videoHeight
    );
    return calculateRotatedFitScale(containerWidth, containerHeight, renderedW, renderedH, rotationDeg);
  } catch (err) {
    console.error('[mediaUtils] Error in calculateRotatedVideoScale:', err);
    return 1;
  } finally {
    // Hoàn tất tính toán rotated video scale
  }
}
