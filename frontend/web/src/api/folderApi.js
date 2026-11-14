import {
  GET_TREE_FOLDER_API,
  GET_FOLDER_CONTENTS_API,
  GET_FOLDER_STATS_API,
  CREATE_FOLDER_API,
  RENAME_FOLDER_API,
  HTTP_METHOD_GET,
  HTTP_METHOD_POST,
  HTTP_METHOD_PATCH,
  DEFAULT_TREE_FOLDER_TIMEOUT_MS,
  DEFAULT_FOLDER_CONTENTS_TIMEOUT_MS,
  DEFAULT_FOLDER_STATS_TIMEOUT_MS,
  DEFAULT_CREATE_FOLDER_TIMEOUT_MS,
  DEFAULT_RENAME_FOLDER_TIMEOUT_MS,
} from './api';

/**
 * Lấy cây thư mục đệ quy của một ổ cứng qua Coordinator (GET /api/v1/tree-folder?drive=...)
 * @param {string} host - Host từ session
 * @param {string|number} port - Port từ session
 * @param {string} drive - Tên/ID ổ cứng (HDD, SSD...)
 * @param {number} timeoutMs - Thời gian chờ tối đa (mặc định: 10000ms)
 * @returns {Promise<{ ok: boolean, data?: Array, error?: string }>}
 */
export async function getFolderTreeApi(host, port, drive = '', timeoutMs = DEFAULT_TREE_FOLDER_TIMEOUT_MS) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) {
    return {
      ok: false,
      error: 'Missing server host or port from session.',
    };
  }

  const query = drive ? `?drive=${encodeURIComponent(drive)}` : '';
  const url = `http://${targetHost}:${targetPort}${GET_TREE_FOLDER_API}${query}`;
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
        error: `Server responded with HTTP ${response.status}`,
      };
    }

    const json = await response.json();
    return {
      ok: true,
      data: Array.isArray(json?.data) ? json.data : [],
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return {
        ok: false,
        error: `Timed out loading folder tree (${Math.round(timeoutMs / 1000)}s).`,
      };
    }
    return {
      ok: false,
      error: err.message || 'Failed to load folder tree from server.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Lấy danh sách nội dung thư mục (folders, pictures, videos) từ Coordinator
 * Endpoint: GET /api/v1/folder?drive=...&path=...
 * @param {string} host - Host hoặc IP của Coordinator từ session
 * @param {string|number} port - Cổng của Coordinator từ session
 * @param {object} params - Tham số truy vấn (drive, path, page, limit, v.v.)
 * @param {number} timeoutMs - Thời gian chờ tối đa (mặc định: 15000ms)
 * @returns {Promise<{ ok: boolean, data?: object, error?: string }>}
 */
export async function getFolderContentsApi(
  host,
  port,
  params = {},
  timeoutMs = DEFAULT_FOLDER_CONTENTS_TIMEOUT_MS
) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) {
    return {
      ok: false,
      error: 'Missing server host or port from session.',
    };
  }

  const queryParams = new URLSearchParams();
  if (params.drive) queryParams.set('drive', String(params.drive).trim());
  if (params.path !== undefined && params.path !== null) queryParams.set('path', String(params.path).trim());
  if (params.page) queryParams.set('page', String(params.page));
  if (params.limit) queryParams.set('limit', String(params.limit));
  if (params.folder_limit) queryParams.set('folder_limit', String(params.folder_limit));
  if (params.picture_limit) queryParams.set('picture_limit', String(params.picture_limit));
  if (params.video_limit) queryParams.set('video_limit', String(params.video_limit));

  const query = queryParams.toString() ? `?${queryParams.toString()}` : '';
  const url = `http://${targetHost}:${targetPort}${GET_FOLDER_CONTENTS_API}${query}`;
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
        error: `Server responded with HTTP ${response.status}`,
      };
    }

    const json = await response.json();
    return {
      ok: true,
      data: json?.data || {
        current_path: '',
        folders: [],
        pictures: [],
        videos: [],
        total_folders: 0,
        total_pictures: 0,
        total_videos: 0,
      },
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return {
        ok: false,
        error: `Timed out loading folder contents (${Math.round(timeoutMs / 1000)}s).`,
      };
    }
    return {
      ok: false,
      error: err.message || 'Failed to load folder contents from server.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Lấy số liệu thống kê đệ quy tổng hợp của thư mục từ SQLite qua Coordinator
 * Endpoint: GET /api/v1/folder/stats?drive=...&path=...
 * @param {string} host - Host hoặc IP của Coordinator
 * @param {string|number} port - Cổng của Coordinator
 * @param {object} params - Tham số truy vấn (drive, path)
 * @param {number} timeoutMs - Thời gian chờ tối đa (mặc định: 10000ms)
 * @returns {Promise<{ ok: boolean, data?: object, error?: string }>}
 */
export async function getFolderStatsApi(
  host,
  port,
  params = {},
  timeoutMs = DEFAULT_FOLDER_STATS_TIMEOUT_MS
) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) {
    return {
      ok: false,
      error: 'Missing server host or port from session.',
    };
  }

  const queryParams = new URLSearchParams();
  if (params.drive) queryParams.set('drive', String(params.drive).trim());
  if (params.path !== undefined && params.path !== null) queryParams.set('path', String(params.path).trim());

  const query = queryParams.toString() ? `?${queryParams.toString()}` : '';
  const url = `http://${targetHost}:${targetPort}${GET_FOLDER_STATS_API}${query}`;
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
        error: `Server responded with HTTP ${response.status}`,
      };
    }

    const json = await response.json();
    return {
      ok: true,
      data: json.data || json,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return {
        ok: false,
        error: `Folder stats request timed out (${Math.round(timeoutMs / 1000)}s).`,
      };
    }
    return {
      ok: false,
      error: err.message || 'Unable to retrieve folder stats from server.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Tạo thư mục mới trên ổ đĩa qua Coordinator (POST /api/v1/folder)
 * @param {string} host - Host hoặc IP từ session
 * @param {string|number} port - Cổng của Coordinator từ session
 * @param {{ drive: string, path: string, name: string }} payload - Thông tin thư mục
 * @param {number} timeoutMs - Thời gian chờ tối đa (mặc định: 10000ms)
 * @returns {Promise<{ ok: boolean, data?: object, message?: string, error?: string }>}
 */
export async function createFolderApi(
  host,
  port,
  payload = {},
  timeoutMs = DEFAULT_CREATE_FOLDER_TIMEOUT_MS
) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) {
    return {
      ok: false,
      error: 'Missing server host or port from session.',
    };
  }

  const name = String(payload.name || '').trim();
  if (!name) {
    return {
      ok: false,
      error: 'Folder name cannot be empty.',
    };
  }

  const url = `http://${targetHost}:${targetPort}${CREATE_FOLDER_API}`;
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
        drive: String(payload.drive || '').trim(),
        path: String(payload.path || '').trim(),
        name,
      }),
      signal: controller.signal,
    });

    const json = await response.json().catch(() => null);

    if (!response.ok) {
      return {
        ok: false,
        error: json?.error || `Server responded with HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      data: json?.data || json,
      message: json?.message || 'Folder created successfully',
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return {
        ok: false,
        error: `Create folder request timed out (${timeoutMs / 1000}s).`,
      };
    }
    return {
      ok: false,
      error: err.message || 'Connection error while creating folder.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Đổi tên thư mục qua Coordinator (PATCH /api/v1/folder)
 * @param {string} host - Host hoặc IP từ session
 * @param {string|number} port - Cổng của Coordinator từ session
 * @param {{ drive: string, path: string, new_name: string }} payload - Thông tin đổi tên thư mục
 * @param {number} timeoutMs - Thời gian chờ tối đa (mặc định: 10000ms)
 * @returns {Promise<{ ok: boolean, data?: object, message?: string, error?: string }>}
 */
export async function renameFolderApi(
  host,
  port,
  payload = {},
  timeoutMs = DEFAULT_RENAME_FOLDER_TIMEOUT_MS
) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) {
    return {
      ok: false,
      error: 'Missing server host or port from session.',
    };
  }

  const newName = String(payload.new_name || '').trim();
  if (!newName) {
    return {
      ok: false,
      error: 'Folder name cannot be empty.',
    };
  }

  const url = `http://${targetHost}:${targetPort}${RENAME_FOLDER_API}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: HTTP_METHOD_PATCH,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        drive: String(payload.drive || '').trim(),
        path: String(payload.path || '').trim(),
        new_name: newName,
      }),
      signal: controller.signal,
    });

    const json = await response.json().catch(() => null);

    if (!response.ok) {
      return {
        ok: false,
        error: json?.error || `Server responded with HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      data: json?.data || json,
      message: json?.message || 'Folder renamed successfully',
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return {
        ok: false,
        error: `Rename request timed out (${timeoutMs / 1000}s).`,
      };
    }
    return {
      ok: false,
      error: err.message || 'Error communicating with server.',
    };
  } finally {
    clearTimeout(timer);
  }
}
