import {
  verifyCookiesApi,
  updateCookiesApi,
  saveCookiesApi,
} from '../api/cookieApi';
import { DEFAULT_VERIFY_TIMEOUT_MS } from '../api/api';
import {
  SOCIAL_PLATFORMS,
  parseNetscapeCookies,
  evaluateCookieUpdateResult,
} from '../utils/cookieUtils';

/**
 * Cookie Management Service (Business Logic & Session RAM State)
 * Tuân thủ Quy tắc 8, 9, 12, 13, 14, 16 trong AGENTS.md.
 * 
 * Quản lý kiểm tra cú pháp Netscape HTTP Cookie, gọi API xác thực,
 * lưu trữ và điều phối cập nhật Cookie mạng xã hội hoàn toàn trong bộ nhớ RAM (không dùng localStorage).
 */

// Bộ nhớ đệm trạng thái Cookies theo phiên làm việc (Session RAM Singleton)
let hasCheckedSessionCookies = false;
let sessionCookiesData = null;
let activeCheckPromise = null;

/**
 * Khởi tạo trạng thái mặc định cho các nền tảng mạng xã hội
 * @returns {Record<string, { raw: string, status: string }>}
 */
export function createDefaultCookiesState() {
  const defaultState = {};
  SOCIAL_PLATFORMS.forEach((p) => {
    defaultState[p.id] = { raw: '', status: 'empty' };
  });
  return defaultState;
}

/**
 * Lấy dữ liệu Cookies đã lưu trong phiên làm việc hiện tại
 * @returns {Record<string, { raw: string, status: string }> | null}
 */
export function getSessionCookiesData() {
  return sessionCookiesData;
}

/**
 * Cập nhật dữ liệu Cookies vào bộ nhớ phiên
 * @param {Record<string, { raw: string, status: string }>} data
 */
export function setSessionCookiesData(data) {
  sessionCookiesData = data;
}

/**
 * Kiểm tra xem phiên làm việc hiện tại đã từng cập nhật cookie toàn bộ nền tảng chưa
 * @returns {boolean}
 */
export function hasCheckedSession() {
  return hasCheckedSessionCookies;
}

/**
 * Đặt cờ đã kiểm tra phiên làm việc
 * @param {boolean} val
 */
export function setHasCheckedSession(val) {
  hasCheckedSessionCookies = Boolean(val);
}

/**
 * Kiểm tra tính hợp lệ sơ bộ của chuỗi Cookie nháp dán vào drawer
 * Tuân thủ Quy tắc 14 (100% English) và Quy tắc 16 (Validation Helper)
 * @param {string} rawInput
 * @param {string} platformName
 * @returns {{ valid: boolean, status?: string, errorNotification?: object }}
 */
export function validateCookieDraftInput(rawInput, platformName) {
  if (!rawInput) {
    return {
      valid: false,
      errorNotification: {
        type: 'error',
        title: 'Empty Input',
        message: 'Please paste cookies first before checking.',
      },
    };
  }

  const localResult = parseNetscapeCookies(rawInput);
  if (localResult.status === 'invalid') {
    return {
      valid: false,
      errorNotification: {
        type: 'error',
        title: 'Invalid Format',
        message: 'Invalid cookie format! Please paste Netscape HTTP Cookie format (# Netscape HTTP Cookie File).',
      },
    };
  }

  if (localResult.status === 'expired') {
    return {
      valid: false,
      errorNotification: {
        type: 'warning',
        title: 'Cookies Expired',
        message: `Cookies for ${platformName} are expired.`,
      },
    };
  }

  return { valid: true, status: localResult.status };
}

/**
 * Điều phối gọi API xác thực Cookie tới Coordinator
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16
 * @param {string} host
 * @param {string|number} port
 * @param {{ platformId: string, rawInput: string, platformName: string }} params
 * @returns {Promise<{ ok: boolean, notification: object }>}
 */
export async function verifyCookie(host, port, { platformId, rawInput, platformName }) {
  try {
    const res = await verifyCookiesApi(host, port, platformId, rawInput, DEFAULT_VERIFY_TIMEOUT_MS);
    const isSuccess = Boolean(res?.isSuccess || res?.ok);
    const data = res?.data || res || {};
    const isValid = Boolean(data.valid);
    const msg = data.message || res?.message || '';

    if (isSuccess && isValid) {
      return {
        ok: true,
        notification: {
          type: 'success',
          title: 'Cookies Valid',
          message: msg || `Cookies for ${platformName} verified active! Click Save to apply.`,
        },
      };
    }
    return {
      ok: false,
      notification: {
        type: 'warning',
        title: 'Verification Failed',
        message: msg || res?.error || `Cookies for ${platformName} are invalid or expired.`,
      },
    };
  } catch (err) {
    return {
      ok: false,
      notification: {
        type: 'error',
        title: 'Check Failed',
        message: err.message || `Connection error while checking ${platformName}.`,
      },
    };
  } finally {
    // Hoàn tất chu kỳ xác thực cookie từ xa
  }
}

/**
 * Điều phối lưu trữ Cookie vào Coordinator và Storage Worker
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16
 * @param {string} host
 * @param {string|number} port
 * @param {{ platformId: string, rawInput: string, platformName: string }} params
 * @returns {Promise<{ ok: boolean, notification: object }>}
 */
export async function saveCookie(host, port, { platformId, rawInput, platformName }) {
  try {
    const res = await saveCookiesApi(host, port, platformId, rawInput);
    const isSuccess = Boolean(res?.isSuccess || res?.ok);
    const data = res?.data || res || {};

    if (!isSuccess || (data.success !== undefined && !data.success)) {
      return {
        ok: false,
        notification: {
          type: 'error',
          title: 'Save Failed',
          message: res?.message || res?.error || `Failed to save cookies for ${platformName}.`,
        },
      };
    }
    return {
      ok: true,
      notification: {
        type: 'success',
        title: 'Cookies Saved',
        message: `Cookies for ${platformName} saved successfully.`,
      },
    };
  } catch (err) {
    return {
      ok: false,
      notification: {
        type: 'error',
        title: 'Save Failed',
        message: err.message || `Error saving cookies for ${platformName}.`,
      },
    };
  } finally {
    // Hoàn tất chu kỳ lưu cookie từ xa
  }
}

/**
 * Điều phối gọi API cập nhật cookie cho một nền tảng tới Coordinator
 * Tuân thủ Quy tắc 8 (try...catch...finally), Quy tắc 13 và Quy tắc 16
 * @param {string} host
 * @param {string|number} port
 * @param {{ platformId: string, platformName: string }} params
 * @returns {Promise<{ ok: boolean, nextStatus: string, notification: object }>}
 */
export async function updateCookie(host, port, { platformId, platformName }) {
  try {
    const res = await updateCookiesApi(host, port, platformId, DEFAULT_VERIFY_TIMEOUT_MS);
    const evalRes = evaluateCookieUpdateResult(res, platformName);
    return { ok: true, nextStatus: evalRes.nextStatus, notification: evalRes.notification };
  } catch (err) {
    return {
      ok: false,
      nextStatus: 'empty',
      notification: {
        type: 'error',
        title: 'Update Failed',
        message: err.message || `Connection error while updating ${platformName}.`,
      },
    };
  } finally {
    // Hoàn tất chu kỳ gọi API cập nhật cookie
  }
}

/**
 * Điều phối kiểm tra cập nhật đồng thời cho toàn bộ danh sách mạng xã hội (Session Singleton Promise)
 * Tuân thủ Quy tắc 8, Quy tắc 9 (RAM Session), Quy tắc 13 và Quy tắc 16
 * @param {{ host: string, port: string|number, onPlatformStart?: Function, onPlatformDone?: Function }} params
 * @returns {Promise<void>}
 */
export function checkAllPlatformsCookies({ host, port, onPlatformStart, onPlatformDone }) {
  if (activeCheckPromise) {
    return activeCheckPromise;
  }

  activeCheckPromise = (async () => {
    try {
      await Promise.allSettled(
        SOCIAL_PLATFORMS.map(async (platform) => {
          onPlatformStart?.(platform.id);
          const result = await updateCookie(host, port, {
            platformId: platform.id,
            platformName: platform.name,
          });
          onPlatformDone?.(platform.id, result.nextStatus);
        })
      );
      hasCheckedSessionCookies = true;
    } catch {
      // Bỏ qua lỗi tổng thể vì từng platform đã có try...catch riêng
    } finally {
      activeCheckPromise = null;
    }
  })();

  return activeCheckPromise;
}

export {
  SOCIAL_PLATFORMS,
  parseNetscapeCookies,
};

export default {
  SOCIAL_PLATFORMS,
  parseNetscapeCookies,
  createDefaultCookiesState,
  getSessionCookiesData,
  setSessionCookiesData,
  hasCheckedSession,
  setHasCheckedSession,
  validateCookieDraftInput,
  verifyCookie,
  saveCookie,
  updateCookie,
  checkAllPlatformsCookies,
};
