import {
  VERIFY_COOKIES_API,
  UPDATE_COOKIES_API,
  SAVE_COOKIES_API,
  HTTP_METHOD_POST,
  DEFAULT_VERIFY_TIMEOUT_MS,
} from './api';
import ApiResponse from '../utils/ApiResponse';

/**
 * Kiểm tra cookie của một nền tảng MXH qua Coordinator (POST /api/v1/cookies/verify)
 * Khi cookies rỗng, Coordinator sẽ đọc cookie từ Storage worker để verify.
 * Timeout được thiết lập dài (65s) vì quá trình xác thực Facebook/MXH cần nhiều thời gian.
 * @param {string} host - Host từ session
 * @param {string|number} port - Port từ session
 * @param {string} platform - Tên nền tảng (facebook, youtube, tiktok, instagram, x)
 * @param {string} cookies - Chuỗi Netscape cookies (hoặc để rỗng nếu kiểm tra cookie đã lưu)
 * @param {number} timeoutMs - Thời gian chờ tối đa (mặc định: 65000ms)
 * @returns {Promise<ApiResponse<{ valid: boolean, message: string, platform?: string }>>}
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
    return ApiResponse.error('Missing server host or port from session.', 'MISSING_HOST_PORT');
  }

  const targetPlatform = String(platform || '').trim();
  if (!targetPlatform) {
    return ApiResponse.error('Platform name is required.', 'MISSING_PLATFORM');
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

    return await ApiResponse.fromFetch(response);
  } catch (err) {
    if (err.name === 'AbortError') {
      return ApiResponse.error(
        `Verification for ${targetPlatform} timed out (${Math.round(timeoutMs / 1000)}s).`,
        'TIMEOUT'
      );
    }

    return ApiResponse.error(
      err.message || 'Error sending cookie verification request to server.',
      'NETWORK_ERROR'
    );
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
 * @returns {Promise<ApiResponse<{ valid: boolean, message: string, platform?: string }>>}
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
    return ApiResponse.error('Missing server host or port from session.', 'MISSING_HOST_PORT');
  }

  const targetPlatform = String(platform || '').trim();
  if (!targetPlatform) {
    return ApiResponse.error('Platform name is required.', 'MISSING_PLATFORM');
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

    return await ApiResponse.fromFetch(response);
  } catch (err) {
    if (err.name === 'AbortError') {
      return ApiResponse.error(
        `Update for ${targetPlatform} timed out (${Math.round(timeoutMs / 1000)}s).`,
        'TIMEOUT'
      );
    }

    return ApiResponse.error(
      err.message || 'Error sending cookie update request to server.',
      'NETWORK_ERROR'
    );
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
 * @returns {Promise<ApiResponse<{ success: boolean, updatedAt?: string }>>}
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
    return ApiResponse.error('Missing server host or port from session.', 'MISSING_HOST_PORT');
  }

  const targetPlatform = String(platform || '').trim();
  if (!targetPlatform) {
    return ApiResponse.error('Platform name is required.', 'MISSING_PLATFORM');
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

    return await ApiResponse.fromFetch(response);
  } catch (err) {
    if (err.name === 'AbortError') {
      return ApiResponse.error(
        `Saving cookies for ${targetPlatform} timed out (${Math.round(timeoutMs / 1000)}s).`,
        'TIMEOUT'
      );
    }

    return ApiResponse.error(
      err.message || 'Error sending save cookies request to server.',
      'NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timer);
  }
}
