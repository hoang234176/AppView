/**
 * API client giao tiếp với dịch vụ Coordinator (:8090)
 * Quản lý tập trung các Endpoints, Methods và Timeouts bằng hằng số VIẾT HOA.
 * Host và Port được truyền động từ phiên làm việc (Session), không dùng hằng số cố định.
 */

// 1. ENDPOINTS VIẾT HOA
export const HEALTH_CHECK_API = '/health';
export const VERIFY_COOKIES_API = '/api/v1/cookies/verify';
export const UPDATE_COOKIES_API = '/api/v1/cookies/update';
export const SAVE_COOKIES_API = '/api/v1/cookies/save';
export const GET_COOKIE_CONTENT_API = '/api/v1/cookies/content';
export const GET_TREE_FOLDER_API = '/api/v1/tree-folder';
export const GET_FOLDER_CONTENTS_API = '/api/v1/folder';
export const GET_FOLDER_STATS_API = '/api/v1/folder/stats';
export const CREATE_FOLDER_API = '/api/v1/folder';
export const RENAME_FOLDER_API = '/api/v1/folder';
export const DELETE_FOLDER_API = '/api/v1/folder';
export const DELETE_PICTURE_API = '/api/v1/picture';
export const DELETE_VIDEO_API = '/api/v1/video';
export const DELETE_BATCH_API = '/api/v1/delete/batch';
export const COPY_FOLDER_API = '/api/v1/copy/folder';
export const COPY_PICTURE_API = '/api/v1/copy/picture';
export const COPY_VIDEO_API = '/api/v1/copy/video';
export const COPY_BATCH_API = '/api/v1/copy/batch';
export const MOVE_FOLDER_API = '/api/v1/folder/move';
export const MOVE_PICTURE_API = '/api/v1/move/picture';
export const MOVE_VIDEO_API = '/api/v1/move/video';
export const MOVE_BATCH_API = '/api/v1/move/batch';
export const STORAGE_DRIVES_API = '/api/v1/storage';

// 2. HTTP METHODS VIẾT HOA
export const HTTP_METHOD_GET = 'GET';
export const HTTP_METHOD_POST = 'POST';
export const HTTP_METHOD_PATCH = 'PATCH';
export const HTTP_METHOD_DELETE = 'DELETE';

// 3. TIMEOUTS VIẾT HOA (Facebook & MXH timeout dài 65s)
export const DEFAULT_HEALTH_TIMEOUT_MS = 5000;
export const DEFAULT_VERIFY_TIMEOUT_MS = 65000;
export const DEFAULT_STORAGE_DRIVES_TIMEOUT_MS = 6000;
export const DEFAULT_TREE_FOLDER_TIMEOUT_MS = 10000;
export const DEFAULT_FOLDER_CONTENTS_TIMEOUT_MS = 15000;
export const DEFAULT_FOLDER_STATS_TIMEOUT_MS = 10000;
export const DEFAULT_CREATE_FOLDER_TIMEOUT_MS = 10000;
export const DEFAULT_RENAME_FOLDER_TIMEOUT_MS = 10000;
export const DEFAULT_DELETE_FOLDER_TIMEOUT_MS = 10000;
export const DEFAULT_DELETE_PICTURE_TIMEOUT_MS = 10000;
export const DEFAULT_DELETE_VIDEO_TIMEOUT_MS = 10000;
export const DEFAULT_DELETE_BATCH_TIMEOUT_MS = 30000;
export const DEFAULT_COPY_FOLDER_TIMEOUT_MS = 0; // 0 = Không giới hạn timeout
export const DEFAULT_COPY_PICTURE_TIMEOUT_MS = 0; // 0 = Không giới hạn timeout
export const DEFAULT_COPY_VIDEO_TIMEOUT_MS = 0; // 0 = Không giới hạn timeout
export const DEFAULT_COPY_BATCH_TIMEOUT_MS = 0; // 0 = Không giới hạn timeout
export const DEFAULT_MOVE_FOLDER_TIMEOUT_MS = 0; // 0 = Không giới hạn timeout
export const DEFAULT_MOVE_PICTURE_TIMEOUT_MS = 0; // 0 = Không giới hạn timeout
export const DEFAULT_MOVE_VIDEO_TIMEOUT_MS = 0; // 0 = Không giới hạn timeout
export const DEFAULT_MOVE_BATCH_TIMEOUT_MS = 0; // 0 = Không giới hạn timeout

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

/**
 * Xóa thư mục qua Coordinator API
 * Endpoint: DELETE /api/v1/folder?drive=...&path=...
 * @param {string} host - Host hoặc IP của Coordinator từ session
 * @param {string|number} port - Cổng của Coordinator từ session
 * @param {{ drive: string, path: string }} params - Thông tin thư mục cần xóa
 * @param {number} timeoutMs - Thời gian chờ tối đa (mặc định: 10000ms)
 * @returns {Promise<{ ok: boolean, data?: object, message?: string, error?: string }>}
 */
async function deleteItemApi(
  host,
  port,
  endpoint,
  defaultItemName,
  params = {},
  timeoutMs = DEFAULT_DELETE_FOLDER_TIMEOUT_MS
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
  const url = `http://${targetHost}:${targetPort}${endpoint}${query}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: HTTP_METHOD_DELETE,
      headers: {
        Accept: 'application/json',
      },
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
      message: json?.message || `${defaultItemName} deleted successfully`,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return {
        ok: false,
        error: `Delete request timed out (${timeoutMs / 1000}s).`,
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

/**
 * Xóa một thư mục khỏi hệ thống file qua DELETE /api/v1/folder
 */
export async function deleteFolderApi(
  host,
  port,
  params = {},
  timeoutMs = DEFAULT_DELETE_FOLDER_TIMEOUT_MS
) {
  try {
    return await deleteItemApi(host, port, DELETE_FOLDER_API, 'Folder', params, timeoutMs);
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error communicating with server.',
    };
  } finally {
    // Hoàn tất chu kỳ xóa thư mục
  }
}

/**
 * Xóa một tệp ảnh khỏi hệ thống file qua DELETE /api/v1/picture
 */
export async function deletePictureApi(
  host,
  port,
  params = {},
  timeoutMs = DEFAULT_DELETE_PICTURE_TIMEOUT_MS
) {
  try {
    return await deleteItemApi(host, port, DELETE_PICTURE_API, 'Picture', params, timeoutMs);
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error communicating with server.',
    };
  } finally {
    // Hoàn tất chu kỳ xóa ảnh
  }
}

/**
 * Xóa một tệp video khỏi hệ thống file qua DELETE /api/v1/video
 */
export async function deleteVideoApi(
  host,
  port,
  params = {},
  timeoutMs = DEFAULT_DELETE_VIDEO_TIMEOUT_MS
) {
  try {
    return await deleteItemApi(host, port, DELETE_VIDEO_API, 'Video', params, timeoutMs);
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error communicating with server.',
    };
  } finally {
    // Hoàn tất chu kỳ xóa video
  }
}

/**
 * Xóa hàng loạt thư mục, ảnh, video qua POST /api/v1/delete/batch
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16
 * @param {string} host - Host hoặc IP Coordinator
 * @param {string|number} port - Cổng Coordinator
 * @param {{ drive: string, items: Array<{ path: string, type: string }> }} payload
 * @param {number} timeoutMs - Thời gian chờ tối đa
 * @returns {Promise<{ ok: boolean, data?: object, message?: string, error?: string }>}
 */
export async function deleteBatchApi(
  host,
  port,
  payload = {},
  timeoutMs = DEFAULT_DELETE_BATCH_TIMEOUT_MS
) {
  try {
    return await postItemOperation(DELETE_BATCH_API, 'Batch delete', host, port, payload, timeoutMs);
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error communicating with server.',
    };
  } finally {
    // Hoàn tất chu kỳ xóa hàng loạt
  }
}

/**
 * Hàm nội bộ thực hiện HTTP POST cho các tác vụ sao chép / di chuyển (folder, picture, video)
 * Tuân thủ Quy tắc 8 (try...catch...finally)
 */
async function postItemOperation(endpoint, actionName, host, port, payload = {}, timeoutMs = 0) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) {
    return {
      ok: false,
      error: 'Missing server host or port from session.',
    };
  }

  const url = `http://${targetHost}:${targetPort}${endpoint}`;
  const controller = new AbortController();
  const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const response = await fetch(url, {
      method: HTTP_METHOD_POST,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const json = await response.json().catch(() => null);

    if (!response.ok) {
      if (response.status === 409 || json?.conflict === true) {
        return {
          ok: false,
          isConflict: true,
          conflictItem: json?.conflict_item || json?.data?.conflict_item || json?.data?.ConflictItem,
          conflictData: json?.data || json,
          error: json?.message || 'Item already exists in destination.',
        };
      }
      return {
        ok: false,
        error: json?.error || `Server responded with HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      data: json?.data || json,
      message: json?.message || `${actionName} completed successfully`,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return {
        ok: false,
        error: `${actionName} request timed out (${timeoutMs / 1000}s).`,
      };
    }
    return {
      ok: false,
      error: err.message || 'Error communicating with server.',
    };
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

/**
 * Gửi yêu cầu sao chép thư mục tới Server qua endpoint POST /api/v1/copy/folder
 * Tuân thủ Quy tắc 8 (try...catch...finally)
 * @param {string} host - Host hoặc IP Coordinator
 * @param {string|number} port - Cổng của Coordinator
 * @param {object} payload - { src_drive, src_path, dest_drive, dest_path, type, resolution }
 * @param {number} timeoutMs - Thời gian chờ tối đa (0 = không giới hạn)
 * @returns {Promise<{ ok: boolean, isConflict?: boolean, conflictData?: object, data?: object, message?: string, error?: string }>}
 */
export async function copyFolderApi(
  host,
  port,
  payload = {},
  timeoutMs = DEFAULT_COPY_FOLDER_TIMEOUT_MS
) {
  try {
    return await postItemOperation(COPY_FOLDER_API, 'Folder copy', host, port, payload, timeoutMs);
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error communicating with server.',
    };
  } finally {
    // Hoàn tất chu kỳ gọi sao chép thư mục
  }
}

/**
 * Gửi yêu cầu sao chép hình ảnh tới Server qua endpoint POST /api/v1/copy/picture
 * @param {string} host - Host hoặc IP Coordinator
 * @param {string|number} port - Cổng của Coordinator
 * @param {object} payload - { src_drive, src_path, dest_drive, dest_path, type, resolution }
 * @param {number} timeoutMs - Thời gian chờ tối đa (0 = không giới hạn)
 * @returns {Promise<{ ok: boolean, isConflict?: boolean, conflictData?: object, data?: object, message?: string, error?: string }>}
 */
export async function copyPictureApi(
  host,
  port,
  payload = {},
  timeoutMs = DEFAULT_COPY_PICTURE_TIMEOUT_MS
) {
  try {
    return await postItemOperation(COPY_PICTURE_API, 'Picture copy', host, port, payload, timeoutMs);
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error communicating with server.',
    };
  } finally {
    // Hoàn tất chu kỳ gọi sao chép ảnh
  }
}

/**
 * Gửi yêu cầu sao chép video tới Server qua endpoint POST /api/v1/copy/video
 * @param {string} host - Host hoặc IP Coordinator
 * @param {string|number} port - Cổng của Coordinator
 * @param {object} payload - { src_drive, src_path, dest_drive, dest_path, type, resolution }
 * @param {number} timeoutMs - Thời gian chờ tối đa (0 = không giới hạn)
 * @returns {Promise<{ ok: boolean, isConflict?: boolean, conflictData?: object, data?: object, message?: string, error?: string }>}
 */
export async function copyVideoApi(
  host,
  port,
  payload = {},
  timeoutMs = DEFAULT_COPY_VIDEO_TIMEOUT_MS
) {
  try {
    return await postItemOperation(COPY_VIDEO_API, 'Video copy', host, port, payload, timeoutMs);
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error communicating with server.',
    };
  } finally {
    // Hoàn tất chu kỳ gọi sao chép video
  }
}

/**
 * Gửi yêu cầu sao chép hàng loạt mục (thư mục, ảnh, video) tới Server qua endpoint POST /api/v1/copy/batch
 * Tuân thủ Quy tắc 8 (try...catch...finally)
 * @param {string} host - Host hoặc IP Coordinator
 * @param {string|number} port - Cổng của Coordinator
 * @param {object} payload - { items, src_drive, dest_drive, dest_path, resolutions }
 * @param {number} timeoutMs - Thời gian chờ tối đa (0 = không giới hạn)
 * @returns {Promise<{ ok: boolean, isConflict?: boolean, conflictData?: object, data?: object, message?: string, error?: string }>}
 */
export async function copyBatchApi(
  host,
  port,
  payload = {},
  timeoutMs = DEFAULT_COPY_BATCH_TIMEOUT_MS
) {
  try {
    return await postItemOperation(COPY_BATCH_API, 'Batch copy', host, port, payload, timeoutMs);
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error communicating with server.',
    };
  } finally {
    // Hoàn tất chu kỳ gọi sao chép hàng loạt
  }
}

/**
 * Di chuyển hàng loạt mục (thư mục, hình ảnh, video) qua endpoint POST /api/v1/move/batch
 * @param {string} host - Host hoặc IP Coordinator
 * @param {string|number} port - Cổng Coordinator
 * @param {object} payload - { src_drive, dest_drive, dest_folder, resolution, items: [{path, type}] }
 * @param {number} timeoutMs - Thời gian chờ tối đa (0 = không giới hạn)
 * @returns {Promise<{ ok: boolean, isConflict?: boolean, conflictData?: object, data?: object, message?: string, error?: string }>}
 */
export async function moveBatchApi(
  host,
  port,
  payload = {},
  timeoutMs = DEFAULT_MOVE_BATCH_TIMEOUT_MS
) {
  try {
    return await postItemOperation(MOVE_BATCH_API, 'Batch move', host, port, payload, timeoutMs);
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error communicating with server.',
    };
  } finally {
    // Hoàn tất chu kỳ gọi di chuyển hàng loạt
  }
}


/**
 * Di chuyển thư mục qua endpoint POST /api/v1/folder/move
 * @param {string} host - Host hoặc IP Coordinator
 * @param {string|number} port - Cổng Coordinator
 * @param {object} payload - { src_drive, src_path, dest_drive, dest_path, type, resolution }
 * @param {number} timeoutMs - Thời gian chờ tối đa (0 = không giới hạn)
 * @returns {Promise<{ ok: boolean, isConflict?: boolean, conflictData?: object, data?: object, message?: string, error?: string }>}
 */
export async function moveFolderApi(
  host,
  port,
  payload = {},
  timeoutMs = DEFAULT_MOVE_FOLDER_TIMEOUT_MS
) {
  try {
    return await postItemOperation(MOVE_FOLDER_API, 'Folder move', host, port, payload, timeoutMs);
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error communicating with server.',
    };
  } finally {
    // Hoàn tất chu kỳ gọi di chuyển thư mục
  }
}

/**
 * Di chuyển hình ảnh qua endpoint POST /api/v1/move/picture
 * @param {string} host - Host hoặc IP Coordinator
 * @param {string|number} port - Cổng Coordinator
 * @param {object} payload - { src_drive, src_path, dest_drive, dest_path, type, resolution }
 * @param {number} timeoutMs - Thời gian chờ tối đa (0 = không giới hạn)
 * @returns {Promise<{ ok: boolean, isConflict?: boolean, conflictData?: object, data?: object, message?: string, error?: string }>}
 */
export async function movePictureApi(
  host,
  port,
  payload = {},
  timeoutMs = DEFAULT_MOVE_PICTURE_TIMEOUT_MS
) {
  try {
    return await postItemOperation(MOVE_PICTURE_API, 'Picture move', host, port, payload, timeoutMs);
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error communicating with server.',
    };
  } finally {
    // Hoàn tất chu kỳ gọi di chuyển ảnh
  }
}

/**
 * Di chuyển video qua endpoint POST /api/v1/move/video
 * @param {string} host - Host hoặc IP Coordinator
 * @param {string|number} port - Cổng Coordinator
 * @param {object} payload - { src_drive, src_path, dest_drive, dest_path, type, resolution }
 * @param {number} timeoutMs - Thời gian chờ tối đa (0 = không giới hạn)
 * @returns {Promise<{ ok: boolean, isConflict?: boolean, conflictData?: object, data?: object, message?: string, error?: string }>}
 */
export async function moveVideoApi(
  host,
  port,
  payload = {},
  timeoutMs = DEFAULT_MOVE_VIDEO_TIMEOUT_MS
) {
  try {
    return await postItemOperation(MOVE_VIDEO_API, 'Video move', host, port, payload, timeoutMs);
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error communicating with server.',
    };
  } finally {
    // Hoàn tất chu kỳ gọi di chuyển video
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

    if (!response.ok) {
      return {
        ok: false,
        error: `Server returned HTTP ${response.status}`,
      };
    }

    const data = await response.json();
    return {
      ok: true,
      drives: Array.isArray(data?.drives) ? data.drives : [],
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return { ok: false, error: 'Connection timed out while retrieving storage drives' };
    }
    return { ok: false, error: err.message || 'Unable to retrieve storage drive information' };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Tải dữ liệu tệp nhị phân ảnh dưới dạng Blob từ URL
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 13
 * @param {string} url - Đường dẫn tệp ảnh
 * @param {AbortSignal} [signal] - Tín hiệu ngắt request
 * @returns {Promise<Blob>} Dữ liệu nhị phân Blob của ảnh
 */
export async function fetchImageBlobApi(url, signal) {
  try {
    const response = await fetch(url, { signal });
    if (!response.ok) {
      throw new Error(`Failed to load image: HTTP ${response.status}`);
    }
    return await response.blob();
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    console.error('[fetchImageBlobApi] Network fetch error:', err);
    throw err;
  } finally {
    // Hoàn tất tải dữ liệu blob ảnh
  }
}

export default {
  HEALTH_CHECK_API,
  STORAGE_DRIVES_API,
  VERIFY_COOKIES_API,
  UPDATE_COOKIES_API,
  GET_COOKIE_CONTENT_API,
  GET_TREE_FOLDER_API,
  GET_FOLDER_CONTENTS_API,
  GET_FOLDER_STATS_API,
  CREATE_FOLDER_API,
  RENAME_FOLDER_API,
  DELETE_FOLDER_API,
  DELETE_PICTURE_API,
  DELETE_VIDEO_API,
  DELETE_BATCH_API,
  COPY_FOLDER_API,
  COPY_PICTURE_API,
  COPY_VIDEO_API,
  COPY_BATCH_API,
  MOVE_FOLDER_API,
  MOVE_PICTURE_API,
  MOVE_VIDEO_API,
  MOVE_BATCH_API,
  HTTP_METHOD_GET,
  HTTP_METHOD_POST,
  HTTP_METHOD_PATCH,
  HTTP_METHOD_DELETE,
  DEFAULT_HEALTH_TIMEOUT_MS,
  DEFAULT_VERIFY_TIMEOUT_MS,
  DEFAULT_STORAGE_DRIVES_TIMEOUT_MS,
  DEFAULT_TREE_FOLDER_TIMEOUT_MS,
  DEFAULT_FOLDER_CONTENTS_TIMEOUT_MS,
  DEFAULT_FOLDER_STATS_TIMEOUT_MS,
  DEFAULT_CREATE_FOLDER_TIMEOUT_MS,
  DEFAULT_RENAME_FOLDER_TIMEOUT_MS,
  DEFAULT_DELETE_FOLDER_TIMEOUT_MS,
  DEFAULT_DELETE_BATCH_TIMEOUT_MS,
  DEFAULT_COPY_FOLDER_TIMEOUT_MS,
  DEFAULT_COPY_PICTURE_TIMEOUT_MS,
  DEFAULT_COPY_VIDEO_TIMEOUT_MS,
  DEFAULT_COPY_BATCH_TIMEOUT_MS,
  DEFAULT_MOVE_FOLDER_TIMEOUT_MS,
  DEFAULT_MOVE_PICTURE_TIMEOUT_MS,
  DEFAULT_MOVE_VIDEO_TIMEOUT_MS,
  DEFAULT_MOVE_BATCH_TIMEOUT_MS,
  checkCoordinatorHealth,
  verifyCookiesApi,
  updateCookiesApi,
  getCookieContentApi,
  getFolderTreeApi,
  getFolderContentsApi,
  getFolderStatsApi,
  createFolderApi,
  renameFolderApi,
  deleteFolderApi,
  deletePictureApi,
  deleteVideoApi,
  deleteBatchApi,
  copyFolderApi,
  copyPictureApi,
  copyVideoApi,
  copyBatchApi,
  moveFolderApi,
  movePictureApi,
  moveVideoApi,
  moveBatchApi,
  getStorageDrivesApi,
  fetchImageBlobApi,
};
