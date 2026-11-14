import {
  VERIFY_COOKIES_API,
  UPDATE_COOKIES_API,
  SAVE_COOKIES_API,
  GET_COOKIE_CONTENT_API,
  HTTP_METHOD_GET,
  HTTP_METHOD_POST,
  DEFAULT_HEALTH_TIMEOUT_MS,
  DEFAULT_VERIFY_TIMEOUT_MS,
} from './api';

/**
 * Kiểm tra cookie của một nền tảng MXH qua Coordinator (POST /api/v1/cookies/verify)
 * Khi cookies rỗng, Coordinator sẽ đọc cookie từ Storage worker để verify.
 * Timeout được thiết lập dài (65s) vì quá trình xác thực Facebook/MXH cần nhiều thời gian.
 * @param {string} host - Host từ session
 * @param {string|number} port - Port từ session
 * @param {string} platform - Tên nền tảng (facebook, youtube, tiktok, instagram, x)
 * @param {string} cookies - Chuỗi Netscape cookies (hoặc để rỗng nếu kiểm tra cookie đã lưu)
 * @param {number} timeoutMs - Thời gian chờ tối đa (mặc định: 65000ms)
 * @returns {Promise<{ ok: boolean, valid?: boolean, message?: string, error?: string }>}
 */
export async function verifyCookiesApi(
  host,
  port,
  platform,
  cookies = '',
  timeoutMs = DEFAULT_VERIFY_TIMEOUT_MS
) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) {
    return {
      ok: false,
      error: 'Missing server host or port from session.',
    };
  }

  const targetPlatform = String(platform || '').trim();
  if (!targetPlatform) {
    return {
      ok: false,
      error: 'Platform name is required.',
    };
  }

  const url = `http://${targetHost}:${targetPort}${VERIFY_COOKIES_API}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: HTTP_METHOD_POST,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        platform: targetPlatform,
        cookies: typeof cookies === 'string' ? cookies : '',
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const errMsg = data?.error || `Server responded with HTTP ${response.status}`;
      return {
        ok: false,
        valid: false,
        message: errMsg,
        error: errMsg,
      };
    }

    return {
      ok: true,
      valid: Boolean(data?.valid),
      message: data?.message || '',
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return {
        ok: false,
        valid: false,
        error: `Verification for ${targetPlatform} timed out (${Math.round(timeoutMs / 1000)}s).`,
      };
    }

    return {
      ok: false,
      valid: false,
      error: err.message || 'Error sending cookie verification request to server.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Cập nhật và làm mới cookie của một nền tảng MXH đã lưu qua Coordinator (POST /api/v1/cookies/update)
 * Coordinator sẽ đọc cookie từ Storage worker, kết nối MXH kiểm tra và tự động cập nhật session tokens mới nhất.
 * @param {string} host - Host từ session
 * @param {string|number} port - Port từ session
 * @param {string} platform - Tên nền tảng (facebook, youtube, tiktok, instagram, x)
 * @param {number} timeoutMs - Thời gian chờ tối đa (mặc định: 65000ms)
 * @returns {Promise<{ ok: boolean, valid?: boolean, message?: string, error?: string }>}
 */
export async function updateCookiesApi(
  host,
  port,
  platform,
  timeoutMs = DEFAULT_VERIFY_TIMEOUT_MS
) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) {
    return {
      ok: false,
      error: 'Missing server host or port from session.',
    };
  }

  const targetPlatform = String(platform || '').trim();
  if (!targetPlatform) {
    return {
      ok: false,
      error: 'Platform name is required.',
    };
  }

  const url = `http://${targetHost}:${targetPort}${UPDATE_COOKIES_API}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: HTTP_METHOD_POST,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        platform: targetPlatform,
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const errMsg = data?.error || `Server responded with HTTP ${response.status}`;
      return {
        ok: false,
        valid: false,
        message: errMsg,
        error: errMsg,
      };
    }

    return {
      ok: true,
      valid: Boolean(data?.valid),
      message: data?.message || '',
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return {
        ok: false,
        valid: false,
        error: `Update for ${targetPlatform} timed out (${Math.round(timeoutMs / 1000)}s).`,
      };
    }

    return {
      ok: false,
      valid: false,
      error: err.message || 'Error sending cookie update request to server.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Lưu/ghi đè file cookie mới của một nền tảng MXH qua Coordinator (POST /api/v1/cookies/save)
 * Coordinator sẽ yêu cầu Storage worker xóa/thay thế file cookie cũ và ghi mới toàn bộ các thuộc tính vừa nhập.
 * @param {string} host - Host từ session
 * @param {string|number} port - Port từ session
 * @param {string} platform - Tên nền tảng (facebook, youtube, tiktok, instagram, x)
 * @param {string} cookies - Chuỗi cookie định dạng Netscape
 * @param {number} timeoutMs - Thời gian chờ tối đa (mặc định: 15000ms)
 * @returns {Promise<{ ok: boolean, success?: boolean, error?: string }>}
 */
export async function saveCookiesApi(
  host,
  port,
  platform,
  cookies,
  timeoutMs = 15000
) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) {
    return {
      ok: false,
      error: 'Missing server host or port from session.',
    };
  }

  const targetPlatform = String(platform || '').trim();
  if (!targetPlatform) {
    return {
      ok: false,
      error: 'Platform name is required.',
    };
  }

  const url = `http://${targetHost}:${targetPort}${SAVE_COOKIES_API}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: HTTP_METHOD_POST,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        platform: targetPlatform,
        cookies: typeof cookies === 'string' ? cookies : '',
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const errMsg = data?.error || `Server responded with HTTP ${response.status}`;
      return {
        ok: false,
        error: errMsg,
      };
    }

    return {
      ok: true,
      success: Boolean(data?.success),
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return {
        ok: false,
        error: `Saving cookies for ${targetPlatform} timed out (${Math.round(timeoutMs / 1000)}s).`,
      };
    }

    return {
      ok: false,
      error: err.message || 'Error sending save cookies request to server.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Lấy nội dung cookie đã lưu của một nền tảng MXH qua Coordinator (GET /api/v1/cookies/content)
 * @param {string} host - Host từ session
 * @param {string|number} port - Port từ session
 * @param {string} platform - Tên nền tảng (facebook, youtube, tiktok, instagram, x)
 * @param {number} timeoutMs - Thời gian chờ tối đa (mặc định: 5000ms)
 * @returns {Promise<{ ok: boolean, exists?: boolean, cookies?: string, error?: string }>}
 */
export async function getCookieContentApi(
  host,
  port,
  platform,
  timeoutMs = DEFAULT_HEALTH_TIMEOUT_MS
) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) {
    return {
      ok: false,
      error: 'Missing server host or port from session.',
    };
  }

  const targetPlatform = String(platform || '').trim();
  if (!targetPlatform) {
    return {
      ok: false,
      error: 'Platform name is required.',
    };
  }

  const url = `http://${targetHost}:${targetPort}${GET_COOKIE_CONTENT_API}?platform=${encodeURIComponent(targetPlatform)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: HTTP_METHOD_GET,
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      return {
        ok: false,
        error: data?.error || `Server responded with HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      exists: Boolean(data?.exists),
      cookies: data?.cookies || '',
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return {
        ok: false,
        error: `Timed out fetching cookies (${Math.round(timeoutMs / 1000)}s).`,
      };
    }

    return {
      ok: false,
      error: err.message || 'Connection error while fetching cookies.',
    };
  } finally {
    clearTimeout(timer);
  }
}
