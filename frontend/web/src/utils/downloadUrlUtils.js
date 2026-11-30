/**
 * Download URL Analysis Utilities
 * Hỗ trợ nhận diện các nền tảng mạng xã hội (Media) và nguồn tệp nén (Archive / MediaFire)
 * Tuân thủ Quy tắc 16 (Single Responsibility, Pure Functions) và Quy tắc 17 (Headless Pure JS)
 */

const ARCHIVE_EXTENSIONS = [
  '.zip',
  '.rar',
  '.7z',
  '.tar',
  '.gz',
  '.tgz',
  '.bz2',
  '.xz',
  '.part1.rar',
];

/**
 * Trích xuất hostname an toàn từ chuỗi URL
 * @param {string} url
 * @returns {string}
 */
export function extractHostname(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  try {
    const withProtocol = trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    return parsed.hostname.toLowerCase();
  } catch {
    const withoutSlash = trimmed.split('/')[0].split('?')[0].toLowerCase();
    return withoutSlash;
  }
}

/**
 * Nhận diện nền tảng mạng xã hội (Media) từ URL
 * Hỗ trợ: facebook, x, instagram, tiktok, youtube, telegram
 * @param {string} url
 * @returns {'facebook' | 'x' | 'instagram' | 'tiktok' | 'youtube' | 'telegram' | null}
 */
export function detectMediaPlatform(url) {
  if (!url || typeof url !== 'string') return null;
  const host = extractHostname(url);
  const lower = url.trim().toLowerCase();

  // YouTube
  if (
    host === 'youtube.com' ||
    host.endsWith('.youtube.com') ||
    host === 'youtu.be' ||
    lower.includes('youtube.com/') ||
    lower.includes('youtu.be/')
  ) {
    return 'youtube';
  }

  // TikTok
  if (
    host === 'tiktok.com' ||
    host.endsWith('.tiktok.com') ||
    lower.includes('tiktok.com/')
  ) {
    return 'tiktok';
  }

  // Facebook
  if (
    host === 'facebook.com' ||
    host.endsWith('.facebook.com') ||
    host === 'fb.watch' ||
    host === 'fb.com' ||
    lower.includes('facebook.com/') ||
    lower.includes('fb.watch/')
  ) {
    return 'facebook';
  }

  // Instagram
  if (
    host === 'instagram.com' ||
    host.endsWith('.instagram.com') ||
    host === 'instagr.am' ||
    lower.includes('instagram.com/')
  ) {
    return 'instagram';
  }

  // X / Twitter
  if (
    host === 'x.com' ||
    host.endsWith('.x.com') ||
    host === 'twitter.com' ||
    host.endsWith('.twitter.com') ||
    lower.includes('x.com/') ||
    lower.includes('twitter.com/')
  ) {
    return 'x';
  }

  // Telegram
  if (
    host === 't.me' ||
    host.endsWith('.t.me') ||
    host === 'telegram.me' ||
    host === 'telegram.dog' ||
    lower.includes('t.me/')
  ) {
    return 'telegram';
  }

  return null;
}

/**
 * Nhận diện nguồn tệp nén (Archive) từ URL (MediaFire hoặc tệp nén trực tiếp)
 * @param {string} url
 * @returns {'mediafire' | 'direct' | null}
 */
export function detectArchiveSource(url) {
  if (!url || typeof url !== 'string') return null;
  const host = extractHostname(url);
  const lower = url.trim().toLowerCase();

  // Nhận diện MediaFire
  if (
    host === 'mediafire.com' ||
    host.endsWith('.mediafire.com') ||
    lower.includes('mediafire.com/')
  ) {
    return 'mediafire';
  }

  // Nhận diện phần mở rộng tệp nén trực tiếp
  const cleanPath = lower.split('?')[0];
  const isDirectArchive = ARCHIVE_EXTENSIONS.some((ext) => cleanPath.endsWith(ext));
  if (isDirectArchive) {
    return 'direct';
  }

  return null;
}

/**
 * Tự động phân loại kiểu URL: 'media', 'archive' hoặc 'none'
 * @param {string} url
 * @returns {'media' | 'archive' | 'none'}
 */
export function detectUrlType(url) {
  if (!url || typeof url !== 'string') return 'none';
  const trimmed = url.trim();
  if (!trimmed) return 'none';

  // Ưu tiên nhận diện Media platform
  const mediaPlatform = detectMediaPlatform(trimmed);
  if (mediaPlatform) {
    return 'media';
  }

  // Nhận diện Archive source (MediaFire hoặc file nén)
  const archiveSource = detectArchiveSource(trimmed);
  if (archiveSource) {
    return 'archive';
  }

  return 'none';
}

/**
 * Trích xuất tên tệp tin gợi ý từ URL
 * @param {string} url
 * @returns {string}
 */
export function extractFileNameFromUrl(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    const cleanPath = url.trim().split('?')[0];
    const segments = cleanPath.split('/').filter(Boolean);
    if (segments.length === 0) return '';

    const last = segments[segments.length - 1];
    // Loại bỏ domain nếu URL chỉ có domain
    if (last.includes('.') && !last.includes(':') && segments.length > 1) {
      return decodeURIComponent(last);
    }
    return segments.length > 1 ? decodeURIComponent(last) : '';
  } catch {
    return '';
  }
}

/**
 * Định dạng dung lượng tệp tin sang chuỗi hiển thị đọc được (B, KB, MB, GB, TB)
 * @param {number} bytes
 * @returns {string}
 */
export function formatFileSize(bytes) {
  if (!bytes || bytes <= 0 || isNaN(bytes)) return '';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = Number(bytes);
  let unitIdx = 0;
  while (size >= 1024 && unitIdx < units.length - 1) {
    size /= 1024;
    unitIdx++;
  }
  return `${size.toFixed(unitIdx === 0 ? 0 : 2)} ${units[unitIdx]}`;
}


/**
 * Trả về tên hiển thị chuẩn đẹp của nền tảng mạng xã hội
 * @param {string|null} platform
 * @returns {string}
 */
export function getPlatformDisplayName(platform) {
  switch (platform) {
    case 'youtube':
      return 'YouTube';
    case 'tiktok':
      return 'TikTok';
    case 'facebook':
      return 'Facebook';
    case 'instagram':
      return 'Instagram';
    case 'x':
      return 'X';
    case 'telegram':
      return 'Telegram';
    default:
      return 'Media';
  }
}

/**
 * Chuẩn hóa URL tải về (Tự động gắn https:// nếu người dùng nhập dạng youtube.com/...)
 * @param {string} rawUrl
 * @returns {string}
 */
export function normalizeDownloadUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

/**
 * Cờ 1: Kiểm tra cấu trúc URL ở Frontend (Fast Fail)
 * Không ép phân loại media hay archive, chỉ kiểm tra URL có cấu trúc hợp lệ
 * @param {string} url
 * @returns {{ isValid: boolean, error?: string, normalizedUrl: string }}
 */
export function validateUrlStructure(url) {
  if (!url || typeof url !== 'string') {
    return {
      isValid: false,
      error: 'Please enter a download URL.',
      normalizedUrl: '',
    };
  }

  const normalized = normalizeDownloadUrl(url);
  if (!normalized) {
    return {
      isValid: false,
      error: 'Please enter a download URL.',
      normalizedUrl: '',
    };
  }

  try {
    const parsed = new URL(normalized);
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return {
        isValid: false,
        error: 'Please enter a valid domain address.',
        normalizedUrl: normalized,
      };
    }
  } catch {
    return {
      isValid: false,
      error: 'Malformed URL structure.',
      normalizedUrl: normalized,
    };
  }

  return {
    isValid: true,
    normalizedUrl: normalized,
  };
}
