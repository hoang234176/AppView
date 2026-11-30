import { getStorageDrivesApi, checkCoordinatorHealth } from '../api/serverApi';

/**
 * Service kiểm tra kết nối Server (Coordinator Health)
 * @param {string} host
 * @param {string|number} port
 * @returns {Promise<{ ok: boolean, data?: object, error?: string }>}
 */
export async function checkServerHealthService(host, port) {
  try {
    const res = await checkCoordinatorHealth(host, port);
    return res;
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Unable to connect to server.',
    };
  }
}

/**
 * Service nạp danh sách và thông số ổ đĩa từ Server
 * Tuân thủ Quy tắc 14 (100% English) và Quy tắc 17 (Headless Pure JS Service)
 * @param {string} host
 * @param {string|number} port
 * @returns {Promise<{ ok: boolean, drives: Array, message?: string, error?: string }>}
 */
export async function loadStorageDrivesService(host, port) {
  try {
    const res = await getStorageDrivesApi(host, port);
    return {
      ok: res.ok,
      drives: Array.isArray(res.drives) ? res.drives : [],
      message: res.message || '',
      error: res.error || '',
    };
  } catch (err) {
    return {
      ok: false,
      drives: [],
      error: err.message || 'Failed to load storage drives.',
    };
  }
}

export default {
  checkServerHealthService,
  loadStorageDrivesService,
};
