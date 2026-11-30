/**
 * Tiện ích xử lý cú pháp và phân tích cookie cho các nền tảng mạng xã hội.
 * Tách biệt logic thuần (pure functions) để dễ quản lý, bảo trì và kiểm thử.
 */

export const SOCIAL_PLATFORMS = [
  {
    id: 'facebook',
    name: 'Facebook',
    iconModifier: 'facebook',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    iconModifier: 'instagram',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    iconModifier: 'tiktok',
  },
  {
    id: 'x',
    name: 'X',
    iconModifier: 'x',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    iconModifier: 'youtube',
  },
];

/**
 * Phân tích nội dung Netscape HTTP Cookie và xác định trạng thái (empty, active, expired, invalid)
 * Định dạng chuẩn: domain \t include_sub \t path \t is_secure \t expiry \t name \t value
 * @param {string} rawText
 * @returns {{ status: 'empty' | 'active' | 'expired' | 'invalid', cookieCount: number, expiredCount: number, message?: string }}
 */
export function parseNetscapeCookies(rawText) {
  if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
    return { status: 'empty', cookieCount: 0, expiredCount: 0 };
  }

  const lines = rawText.split('\n');
  const validCookies = [];
  const now = Math.floor(Date.now() / 1000);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }

    // Tách theo tab hoặc ít nhất 2 khoảng trắng liên tiếp
    const parts = line.split(/\t+|\s{2,}/);
    if (parts.length >= 6) {
      const expiry = parseInt(parts[4], 10);
      const isTimestamp = !isNaN(expiry);
      validCookies.push({
        domain: parts[0],
        path: parts[2],
        expiry: isTimestamp ? expiry : 0,
        name: parts[parts.length - 2] || parts[5],
        value: parts[parts.length - 1] || parts[6],
      });
    }
  }

  if (validCookies.length === 0) {
    if (rawText.includes('# Netscape HTTP Cookie File')) {
      return { status: 'empty', cookieCount: 0, expiredCount: 0 };
    }
    return { status: 'invalid', message: 'No valid Netscape cookie entries found.' };
  }

  let expiredCount = 0;
  let hasValidUnexpired = false;

  for (const cookie of validCookies) {
    if (cookie.expiry > 0) {
      if (cookie.expiry < now) {
        expiredCount++;
      } else {
        hasValidUnexpired = true;
      }
    } else {
      // Session cookie (expiry = 0) luôn được coi là hợp lệ
      hasValidUnexpired = true;
    }
  }

  if (!hasValidUnexpired && expiredCount > 0) {
    return { status: 'expired', cookieCount: validCookies.length, expiredCount };
  }

  return { status: 'active', cookieCount: validCookies.length, expiredCount };
}

/**
 * Lấy host và port của Server từ session state (serverConfig)
 * Tuân thủ Quy tắc 9 (Session State Invariant): Không đọc trực tiếp từ localStorage
 * @param {object} serverConfig
 * @returns {{ host: string, port: string }}
 */
export function resolveCoordinatorHostPort(serverConfig) {
  const host = serverConfig?.coordinator?.host ? String(serverConfig.coordinator.host).trim() : '';
  const port = serverConfig?.coordinator?.port ? String(serverConfig.coordinator.port).trim() : '';
  return { host, port };
}

/**
 * Đánh giá phản hồi cập nhật cookie từ Coordinator và trả về trạng thái cùng thông báo tương ứng
 * @param {object} res - Phản hồi từ updateCookiesApi (hỗ trợ cả ApiResponse và legacy result)
 * @param {string} platformName - Tên hiển thị của nền tảng
 * @returns {{ nextStatus: 'active' | 'empty' | 'expired', notification: object | null }}
 */
export function evaluateCookieUpdateResult(res, platformName) {
  const isSuccess = Boolean(res?.isSuccess || res?.ok);
  const data = res?.data || res || {};
  const isValid = Boolean(data.valid);
  const message = String(data.message || res?.message || '');
  const errorMsg = String(res?.message || res?.error || '');

  if (!isSuccess) {
    return {
      nextStatus: 'empty',
      notification: {
        type: 'error',
        title: 'Update Error',
        message: errorMsg || `Failed to update ${platformName} cookies.`,
      },
    };
  }

  if (isValid) {
    return {
      nextStatus: 'active',
      notification: {
        type: 'success',
        title: 'Cookies Updated',
        message: message || `Cookies for ${platformName} are updated and active.`,
      },
    };
  }

  const msg = message.toLowerCase();
  const isEmpty =
    msg.includes('no cookies') ||
    msg.includes('empty') ||
    msg.includes('not found') ||
    msg.includes('none');

  const nextStatus = isEmpty ? 'empty' : 'expired';
  return {
    nextStatus,
    notification: {
      type: isEmpty ? 'error' : 'warning',
      title: isEmpty ? 'No Cookies Set' : 'Cookies Expired',
      message: isEmpty
        ? `No cookies configured for ${platformName}.`
        : `Cookies for ${platformName} are invalid or expired.`,
    },
  };
}
