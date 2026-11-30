import {
  PREVIEW_DOWNLOAD_API,
  PROBE_DOWNLOAD_V2_API,
  CONFIRM_DOWNLOAD_V2_API,
  DOWNLOADS_V2_API,
  HTTP_METHOD_GET,
  HTTP_METHOD_POST,
  DEFAULT_PREVIEW_DOWNLOAD_TIMEOUT_MS,
} from './api';
import ApiResponse from '../utils/ApiResponse';

/**
 * Gửi yêu cầu kiểm tra/preview liên kết tải về tới Coordinator (POST /api/v1/download/preview)
 * Tầng API: Thuần túy thực hiện Network I/O
 * Tuân thủ Quy tắc 8 (try...catch...finally), Quy tắc 14 (100% English) và Quy tắc 17 trong AGENTS.md
 *
 * @param {string} host - Host Coordinator từ session
 * @param {string|number} port - Port Coordinator từ session
 * @param {string} downloadUrl - Đường dẫn cần kiểm tra tải về
 * @param {'media' | 'archive'} downloadType - Loại tải về
 * @param {number} timeoutMs - Thời gian chờ tối đa
 * @returns {Promise<{ ok: boolean, data?: object, error?: string }>}
 */
export async function probeDownloadUrlApi(
  host,
  port,
  downloadUrl,
  downloadType = 'media',
  timeoutMs = DEFAULT_PREVIEW_DOWNLOAD_TIMEOUT_MS
) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  // Nếu có kết nối server thực tế, gửi request tới endpoint Coordinator
  if (targetHost && targetPort) {
    const endpoint = `http://${targetHost}:${targetPort}${PREVIEW_DOWNLOAD_API}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(endpoint, {
        method: HTTP_METHOD_POST,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ url: downloadUrl, type: downloadType }),
        signal: controller.signal,
      });

      if (response.ok) {
        const json = await response.json();
        return {
          ok: true,
          data: json?.data || json || {},
        };
      }
    } catch {
      // Khi server chưa sẵn sàng hoặc timeout, trả về lỗi kết nối
    } finally {
      clearTimeout(timer);
    }
  }

  // Khi chưa có kết nối server hoặc endpoint chưa sẵn sàng, trả về trạng thái không khả dụng (không dùng dữ liệu mẫu)
  return {
    ok: false,
    error: 'Download preview API is not available.',
  };
}

/**
 * Gửi yêu cầu probe v2 bóc tách link tải về tới Coordinator (POST /api/v2/download/probe)
 * Tầng API: Thuần túy thực hiện Network I/O
 * @param {string} host - Host Coordinator từ session
 * @param {string|number} port - Port Coordinator từ session
 * @param {string} downloadUrl - Đường dẫn cần probe
 * @param {'media' | 'archive'} downloadType - Loại tải về
 * @param {number} timeoutMs - Thời gian chờ tối đa
 * @returns {Promise<{ ok: boolean, data?: object, error?: string }>}
 */
export async function probeDownloadUrlV2Api(
  host,
  port,
  downloadUrl,
  downloadType = 'archive',
  timeoutMs = DEFAULT_PREVIEW_DOWNLOAD_TIMEOUT_MS
) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) {
    return ApiResponse.error('Server host and port are required.', 'MISSING_HOST_PORT');
  }

  const endpoint = `http://${targetHost}:${targetPort}${PROBE_DOWNLOAD_V2_API}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: HTTP_METHOD_POST,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ url: downloadUrl, type: downloadType }),
      signal: controller.signal,
    });

    return await ApiResponse.fromFetch(response);
  } catch (err) {
    if (err.name === 'AbortError') {
      return ApiResponse.error(`Probe request timed out (${timeoutMs / 1000}s).`, 'TIMEOUT');
    }
    return ApiResponse.error(err.message || 'Connection timeout or network failure.', 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Gửi yêu cầu xác nhận tải về v2 tới Coordinator (POST /api/v2/download/confirm)
 * @param {string} host - Host Coordinator từ session
 * @param {string|number} port - Port Coordinator từ session
 * @param {object} payload - Thông tin xác nhận tải { downloadUrl, source, driveId, destination, fileName, password, autoOptimize, items, archiveType }
 * @param {number} timeoutMs - Thời gian chờ tối đa
 * @returns {Promise<ApiResponse<object>>}
 */
export async function confirmDownloadV2Api(
  host,
  port,
  payload,
  timeoutMs = DEFAULT_PREVIEW_DOWNLOAD_TIMEOUT_MS
) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) {
    return ApiResponse.error('Server host and port are required.', 'MISSING_HOST_PORT');
  }

  const endpoint = `http://${targetHost}:${targetPort}${CONFIRM_DOWNLOAD_V2_API}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: HTTP_METHOD_POST,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    return await ApiResponse.fromFetch(response);
  } catch (err) {
    if (err.name === 'AbortError') {
      return ApiResponse.error(`Confirm request timed out (${timeoutMs / 1000}s).`, 'TIMEOUT');
    }
    return ApiResponse.error(err.message || 'Connection timeout or network failure.', 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Lấy danh sách tác vụ tải về v2 từ Coordinator (GET /api/v2/download)
 * Tầng API: Thuần túy thực hiện Network I/O
 * Tuân thủ Quy tắc 8 (try...catch...finally), Quy tắc 14 (100% English) và Quy tắc 17 trong AGENTS.md
 * @param {string} host - Host Coordinator từ session
 * @param {string|number} port - Port Coordinator từ session
 * @returns {Promise<ApiResponse<Array<object>>>}
 */
export async function fetchDownloadsListV2Api(host, port) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) {
    return ApiResponse.error('Server host and port are required.', 'MISSING_HOST_PORT');
  }

  const endpoint = `http://${targetHost}:${targetPort}${DOWNLOADS_V2_API}`;
  try {
    const response = await fetch(endpoint, {
      method: HTTP_METHOD_GET,
      headers: { Accept: 'application/json' },
    });

    return await ApiResponse.fromFetch(response);
  } catch (err) {
    return ApiResponse.error(err.message || 'Connection error while fetching downloads.', 'NETWORK_ERROR');
  }
}

/**
 * Gửi yêu cầu giải nén lại với mật khẩu tới Coordinator (POST /api/v1/download/{id}/extract)
 * Tầng API: Thuần túy thực hiện Network I/O
 * @param {string} host - Host Coordinator từ session
 * @param {string|number} port - Port Coordinator từ session
 * @param {string} jobId - ID tác vụ tải
 * @param {string} password - Mật khẩu giải nén
 * @param {number} timeoutMs - Thời gian chờ tối đa
 * @returns {Promise<ApiResponse<object>>}
 */
export async function retryExtractArchiveApi(
  host,
  port,
  jobId,
  password,
  timeoutMs = DEFAULT_PREVIEW_DOWNLOAD_TIMEOUT_MS
) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();
  const targetJobId = String(jobId || '').trim();

  if (!targetHost || !targetPort) {
    return ApiResponse.error('Server host and port are required.', 'MISSING_HOST_PORT');
  }
  if (!targetJobId) {
    return ApiResponse.error('Job ID is required.', 'MISSING_JOB_ID');
  }

  const endpoint = `http://${targetHost}:${targetPort}/api/v1/download/${encodeURIComponent(targetJobId)}/extract`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: HTTP_METHOD_POST,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ password }),
      signal: controller.signal,
    });

    return await ApiResponse.fromFetch(response);
  } catch (err) {
    if (err.name === 'AbortError') {
      return ApiResponse.error(`Extract retry timed out (${timeoutMs / 1000}s).`, 'TIMEOUT');
    }
    return ApiResponse.error(err.message || 'Connection timeout or network failure.', 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}





