import {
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
  HTTP_METHOD_POST,
  HTTP_METHOD_DELETE,
  DEFAULT_DELETE_FOLDER_TIMEOUT_MS,
  DEFAULT_DELETE_PICTURE_TIMEOUT_MS,
  DEFAULT_DELETE_VIDEO_TIMEOUT_MS,
  DEFAULT_DELETE_BATCH_TIMEOUT_MS,
  DEFAULT_COPY_FOLDER_TIMEOUT_MS,
  DEFAULT_COPY_PICTURE_TIMEOUT_MS,
  DEFAULT_COPY_VIDEO_TIMEOUT_MS,
  DEFAULT_COPY_BATCH_TIMEOUT_MS,
  DEFAULT_MOVE_FOLDER_TIMEOUT_MS,
  DEFAULT_MOVE_PICTURE_TIMEOUT_MS,
  DEFAULT_MOVE_VIDEO_TIMEOUT_MS,
  DEFAULT_MOVE_BATCH_TIMEOUT_MS,
} from './api';

/**
 * Xóa thư mục qua Coordinator API
 * Endpoint: DELETE /api/v1/folder?drive=...&path=...
 * @param {string} host - Host hoặc IP của Coordinator từ session
 * @param {string|number} port - Cổng của Coordinator từ session
 * @param {string} endpoint - API endpoint
 * @param {string} defaultItemName - Tên hiển thị của mục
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
