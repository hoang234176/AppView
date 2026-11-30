import {
  HEALTH_CHECK_API,
  STORAGE_DRIVES_API,
  HTTP_METHOD_GET,
  DEFAULT_HEALTH_TIMEOUT_MS,
  DEFAULT_STORAGE_DRIVES_TIMEOUT_MS,
} from './api';
import ApiResponse from '../utils/ApiResponse';

/**
 * Kiểm tra kết nối tới dịch vụ Coordinator qua endpoint GET /health
 * @param {string} host - Host hoặc IP từ session
 * @param {string|number} port - Cổng của Coordinator từ session
 * @param {number} timeoutMs - Thời gian chờ tối đa (mặc định: 5000ms)
 * @returns {Promise<{ ok: boolean, data?: { status: string, workers: number }, error?: string }>}
 */
export async function checkCoordinatorHealth(host, port, timeoutMs = DEFAULT_HEALTH_TIMEOUT_MS) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) {
    return {
      ok: false,
      error: 'Missing server host or port from session.',
    };
  }

  const url = `http://${targetHost}:${targetPort}${HEALTH_CHECK_API}`;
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

    if (!response.ok) {
      return {
        ok: false,
        error: `Server responded with HTTP ${response.status} (${response.statusText || 'Error'})`,
      };
    }

    const data = await response.json();
    return {
      ok: true,
      data,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return {
        ok: false,
        error: `Connection timed out (${Math.round(timeoutMs / 1000)}s). Please check server.`,
      };
    }

    return {
      ok: false,
      error: err.message || 'Unable to connect to server. Please ensure server is running.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Lấy danh sách ổ đĩa và thông tin lưu trữ từ Coordinator (/api/v1/storage)
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 13
 * @param {string} host - Host hoặc IP Coordinator
 * @param {string|number} port - Cổng Coordinator
 * @param {number} timeoutMs - Thời gian chờ tối đa (ms)
 * @returns {Promise<{ ok: boolean, drives?: Array, error?: string }>}
 */
export async function getStorageDrivesApi(
  host,
  port,
  timeoutMs = DEFAULT_STORAGE_DRIVES_TIMEOUT_MS
) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) {
    return { ok: false, error: 'Host or Port is not configured' };
  }

  const url = `http://${targetHost}:${targetPort}${STORAGE_DRIVES_API}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: HTTP_METHOD_GET,
      signal: controller.signal,
    });

    const apiRes = await ApiResponse.fromFetch(response);
    const result = apiRes.toResult();

    // Đồng bộ thuộc tính drives từ payload
    const drives = Array.isArray(result.data?.drives)
      ? result.data.drives
      : Array.isArray(result.data)
      ? result.data
      : [];

    return {
      ok: result.ok,
      drives,
      message: result.message,
      error: result.error,
      code: result.code,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return { ok: false, drives: [], error: 'Connection timed out while retrieving storage drives' };
    }
    return { ok: false, drives: [], error: err.message || 'Unable to retrieve storage drive information' };
  } finally {
    clearTimeout(timeoutId);
  }
}
