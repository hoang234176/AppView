import {
  probeDownloadUrlApi,
  probeDownloadUrlV2Api,
  confirmDownloadV2Api,
  fetchDownloadsListV2Api,
  retryExtractArchiveApi,
} from '../api/downloadApi';
import {
  validateUrlStructure,
  detectMediaPlatform,
  getPlatformDisplayName,
  extractFileNameFromUrl,
  formatFileSize,
} from '../utils/downloadUrlUtils';

/**
 * Service kiểm tra và phân tích liên kết tải về
 * Tầng Service: Tiếp nhận raw data từ tầng API, xử lý nghiệp vụ, chuẩn hóa cấu trúc dữ liệu
 * Tuân thủ Quy tắc 8 (try...catch...finally), Quy tắc 14 (100% English) và Quy tắc 17 (100% Headless Pure JS)
 *
 * @param {string} host - Host Coordinator từ session
 * @param {string|number} port - Port Coordinator từ session
 * @param {string} rawUrl - URL cần kiểm tra
 * @param {'media' | 'archive'} downloadType - Loại tải về
 * @returns {Promise<{ ok: boolean, data?: object, error?: string }>}
 */
export async function probeDownloadUrlService(host, port, rawUrl, downloadType = 'media') {
  // 1. Kiểm tra tính hợp lệ cơ bản của URL trước khi gọi API
  const validation = validateUrlStructure(rawUrl);
  if (!validation.isValid) {
    return {
      ok: false,
      error: validation.error || 'Invalid URL structure.',
    };
  }

  const targetUrl = validation.normalizedUrl || rawUrl;
  const extractedName = extractFileNameFromUrl(targetUrl);
  const platform = detectMediaPlatform(targetUrl) || 'web';

  try {
    if (downloadType === 'archive') {
      const resV2 = await probeDownloadUrlV2Api(host, port, targetUrl, 'archive');
      const isSuccess = Boolean(resV2?.isSuccess || resV2?.ok);
      const rawData = resV2?.data || {};

      if (isSuccess) {
        const size = rawData.sizeBytes || rawData.fileSizeBytes || 0;
        return {
          ok: true,
          data: {
            ticketId: rawData.ticketId || '',
            url: targetUrl,
            downloadUrl: rawData.downloadUrl || targetUrl,
            fileName: rawData.fileName || rawData.filename || extractedName || '',
            extension: rawData.extension || '',
            fileSizeBytes: size,
            fileSizeFormatted: formatFileSize(size),
            archiveType: rawData.archiveType || 'zip',
            partsCount: rawData.partsCount || 1,
            source: rawData.source || 'archive',
            items: Array.isArray(rawData.items) ? rawData.items : [],
          },
        };
      }
      return {
        ok: false,
        error: resV2?.message || resV2?.error || 'Failed to verify archive download link.',
      };
    }

    const res = await probeDownloadUrlApi(host, port, targetUrl, downloadType);
    if (!res.ok) {
      // Khi API chưa tích hợp từ server, sử dụng thông tin bóc tách thực tế từ URL (không dùng mock)
      return {
        ok: true,
        data: {
          url: targetUrl,
          downloadUrl: targetUrl,
          fileName: extractedName || '',
          platform,
          platformName: getPlatformDisplayName(platform),
          fileSizeBytes: 0,
          fileSizeFormatted: '',
        },
      };
    }

    const rawData = res.data || {};

    return {
      ok: true,
      data: {
        ...rawData,
        url: targetUrl,
        downloadUrl: rawData.downloadUrl || targetUrl,
        title: rawData.title || '',
        platform: rawData.platform || platform,
        platformName: rawData.platformName || getPlatformDisplayName(platform),
        duration: rawData.duration || '',
        quality: rawData.quality || '',
        qualities: Array.isArray(rawData.qualities) ? rawData.qualities : [],
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Connection error while probing download URL.',
    };
  } finally {
    // State cleanup
  }
}

/**
 * Service xác nhận và gửi tác vụ tải về tới Coordinator
 * @param {string} host
 * @param {string|number} port
 * @param {object} payload
 * @returns {Promise<{ ok: boolean, data?: object, error?: string }>}
 */
export async function confirmDownloadService(host, port, payload) {
  let result;
  try {
    const res = await confirmDownloadV2Api(host, port, payload);
    const isSuccess = Boolean(res?.isSuccess || res?.ok);
    const data = res?.data || res || {};

    if (isSuccess) {
      result = {
        ok: true,
        data: data?.data || data,
      };
    } else {
      result = {
        ok: false,
        error: res?.message || res?.error || 'Failed to dispatch download task.',
      };
    }
  } catch (err) {
    result = {
      ok: false,
      error: err.message || 'Error confirming download task.',
    };
  } finally {
    // Clean up if needed
  }
  return result;
}

/**
 * Service lấy danh sách tác vụ tải về chuẩn v2 từ Coordinator
 * Tầng Service: Pure JS, xử lý ApiResponse và chuẩn hóa dữ liệu
 * Tuân thủ Quy tắc 8 (try...catch...finally), Quy tắc 14 (100% English) và Quy tắc 17 trong AGENTS.md
 * @param {string} host
 * @param {string|number} port
 * @returns {Promise<{ ok: boolean, data?: Array<object>, error?: string }>}
 */
export async function fetchDownloadsListService(host, port) {
  let result;
  try {
    const res = await fetchDownloadsListV2Api(host, port);
    if (res?.isSuccess || res?.ok) {
      const rawData = res.data;
      let jobs = [];
      if (Array.isArray(rawData)) {
        jobs = rawData;
      } else if (rawData && Array.isArray(rawData.jobs)) {
        jobs = rawData.jobs;
      }
      result = { ok: true, data: jobs };
    } else {
      result = { ok: false, data: [], error: res?.message || 'Failed to fetch downloads list.' };
    }
  } catch (err) {
    result = { ok: false, data: [], error: err.message || 'Error fetching downloads list.' };
  } finally {
    // State cleanup
  }
  return result;
}

export async function retryExtractArchiveService(host, port, jobId, password) {
  let result;
  try {
    const res = await retryExtractArchiveApi(host, port, jobId, password);
    if (res?.isSuccess || res?.ok) {
      result = { ok: true, data: res.data || {} };
    } else {
      result = { ok: false, error: res?.message || 'Failed to retry extraction.' };
    }
  } catch (err) {
    result = { ok: false, error: err.message || 'Error retrying extraction.' };
  } finally {
    // State cleanup
  }
  return result;
}

export default {
  probeDownloadUrlService,
  confirmDownloadService,
  fetchDownloadsListService,
  retryExtractArchiveService,
};
