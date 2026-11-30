import {
  getFolderTreeApi,
  getFolderContentsApi,
  getFolderStatsApi,
  createFolderApi,
  renameFolderApi,
} from '../api/folderApi';

/**
 * Chuẩn hóa định danh ổ đĩa (hỗ trợ HDD/SSD và legacy drive-1/drive-2)
 * @param {string} drive
 * @returns {string}
 */
export function normalizeDriveId(drive) {
  if (!drive) return '';
  const s = String(drive).trim().toUpperCase();
  if (s === 'DRIVE-1') return 'HDD';
  if (s === 'DRIVE-2') return 'SSD';
  return s;
}

/**
 * Kiểm tra sự kiện hệ thống tệp tin có thuộc ổ đĩa đang hoạt động hay không
 * @param {string} eventDriveRaw
 * @param {string} currentDriveRaw
 * @returns {boolean}
 */
export function isMatchingDriveEvent(eventDriveRaw, currentDriveRaw) {
  const eventDrive = normalizeDriveId(eventDriveRaw);
  const currentDrive = normalizeDriveId(currentDriveRaw);
  return !eventDrive || eventDrive === currentDrive;
}

/**
 * Chuẩn hóa đường dẫn thư mục
 * @param {string} path
 * @returns {string}
 */
export function sanitizeFolderPath(path) {
  return String(path || '').trim();
}

/**
 * Tạo khóa định danh duy nhất cho thư mục dựa trên ổ đĩa và đường dẫn
 * @param {string} drive
 * @param {string} path
 * @returns {string}
 */
export function buildFolderRequestKey(drive, path) {
  const normDrive = normalizeDriveId(drive);
  const cleanPath = sanitizeFolderPath(path);
  return `${normDrive}:${cleanPath}`;
}

/**
 * Tải và định dạng cấu trúc cây thư mục (Folder Tree)
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 14 (100% English errors)
 * @param {string} host
 * @param {string|number} port
 * @param {string} drive
 * @returns {Promise<{ ok: boolean, folders: Array, error?: string }>}
 */
export async function loadFolderTree(host, port, drive) {
  const targetDrive = normalizeDriveId(drive);
  try {
    const res = await getFolderTreeApi(host, port, targetDrive);
    if (res.ok && Array.isArray(res.data)) {
      return {
        ok: true,
        folders: res.data,
      };
    }

    return {
      ok: false,
      folders: [],
      error: res.error || `Cannot retrieve folder structure for ${targetDrive}.`,
    };
  } catch (err) {
    return {
      ok: false,
      folders: [],
      error: err.message || `An error occurred while loading folder tree for ${targetDrive}.`,
    };
  } finally {
    // Hoàn tất chu kỳ tải cây thư mục
  }
}

/**
 * Tải và chuẩn hóa danh sách nội dung thư mục (folders, pictures, videos)
 * Hỗ trợ minDelayMs để chống hiện tượng chớp nháy giao diện (anti-flicker delay)
 * @param {string} host
 * @param {string|number} port
 * @param {{ drive: string, path: string, minDelayMs?: number }} params
 * @returns {Promise<{ ok: boolean, data: object|null, error?: string }>}
 */
export async function loadFolderContents(host, port, { drive, path, minDelayMs = 0 }) {
  const targetDrive = normalizeDriveId(drive);
  const targetPath = sanitizeFolderPath(path);

  const delayPromise = minDelayMs > 0
    ? new Promise((resolve) => setTimeout(resolve, minDelayMs))
    : Promise.resolve();

  try {
    const [res] = await Promise.all([
      getFolderContentsApi(host, port, {
        drive: targetDrive,
        path: targetPath,
      }),
      delayPromise,
    ]);

    if (res.ok && res.data) {
      const payload = res.data;
      const currentPathVal = payload.currentPath || payload.current_path || targetPath;
      const totalFoldersVal = typeof payload.totalFolders === 'number'
        ? payload.totalFolders
        : typeof payload.total_folders === 'number'
        ? payload.total_folders
        : 0;
      const totalPicturesVal = typeof payload.totalPictures === 'number'
        ? payload.totalPictures
        : typeof payload.total_pictures === 'number'
        ? payload.total_pictures
        : 0;
      const totalVideosVal = typeof payload.totalVideos === 'number'
        ? payload.totalVideos
        : typeof payload.total_videos === 'number'
        ? payload.total_videos
        : 0;

      return {
        ok: true,
        data: {
          currentPath: currentPathVal,
          current_path: currentPathVal, // backward compatibility
          folders: Array.isArray(payload.folders) ? payload.folders : [],
          pictures: Array.isArray(payload.pictures) ? payload.pictures : [],
          videos: Array.isArray(payload.videos) ? payload.videos : [],
          totalFolders: totalFoldersVal,
          total_folders: totalFoldersVal,
          totalPictures: totalPicturesVal,
          total_pictures: totalPicturesVal,
          totalVideos: totalVideosVal,
          total_videos: totalVideosVal,
        },
      };
    }

    return {
      ok: false,
      data: null,
      error: res.error || `Cannot retrieve contents for ${targetDrive}/${targetPath}`,
    };
  } catch (err) {
    return {
      ok: false,
      data: null,
      error: err.message || `An error occurred while loading contents for ${targetDrive}/${targetPath}`,
    };
  } finally {
    // Hoàn tất chu kỳ tải nội dung thư mục
  }
}

/**
 * Tải thông tin thống kê đệ quy tổng hợp của thư mục (dung lượng, số lượng tệp con)
 * @param {string} host
 * @param {string|number} port
 * @param {{ drive: string, path: string }} params
 * @returns {Promise<{ ok: boolean, stats: object|null, error?: string }>}
 */
export async function loadFolderStats(host, port, { drive, path }) {
  const targetDrive = normalizeDriveId(drive);
  const targetPath = sanitizeFolderPath(path);

  try {
    const res = await getFolderStatsApi(host, port, {
      drive: targetDrive,
      path: targetPath,
    });

    if (res.ok && res.data) {
      return {
        ok: true,
        stats: res.data,
      };
    }

    return {
      ok: false,
      stats: null,
      error: res.error || `Cannot retrieve stats for ${targetDrive}/${targetPath}`,
    };
  } catch (err) {
    return {
      ok: false,
      stats: null,
      error: err.message || `An error occurred while loading stats for ${targetDrive}/${targetPath}`,
    };
  } finally {
    // Hoàn tất chu kỳ nạp số liệu thống kê thư mục
  }
}

/**
 * Tạo thư mục mới trên ổ đĩa đích qua Coordinator API
 * @param {string} host
 * @param {string|number} port
 * @param {{ drive: string, path: string, name: string }} params
 * @returns {Promise<{ ok: boolean, data?: object, error?: string }>}
 */
export async function createFolderService(host, port, { drive, path, name }) {
  const targetDrive = normalizeDriveId(drive);
  const targetPath = sanitizeFolderPath(path);
  const trimmedName = String(name || '').trim();

  try {
    const res = await createFolderApi(host, port, {
      drive: targetDrive,
      path: targetPath,
      name: trimmedName,
    });

    const isSuccess = Boolean(res?.isSuccess || res?.ok);
    const data = res?.data || res || {};

    if (isSuccess) {
      return {
        ok: true,
        data: data?.data || data,
      };
    }

    return {
      ok: false,
      error: res?.message || res?.error || 'Unable to create folder.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'An error occurred while creating folder.',
    };
  }
}

/**
 * Đổi tên thư mục trên ổ đĩa qua Coordinator API
 * @param {string} host
 * @param {string|number} port
 * @param {{ drive: string, path: string, newName: string }} params
 * @returns {Promise<{ ok: boolean, data?: object, message?: string, error?: string }>}
 */
export async function renameFolderService(host, port, { drive, path, newName }) {
  const targetDrive = normalizeDriveId(drive);
  const targetPath = sanitizeFolderPath(path);
  const trimmedName = String(newName || '').trim();

  try {
    const res = await renameFolderApi(host, port, {
      drive: targetDrive,
      path: targetPath,
      new_name: trimmedName,
    });

    const isSuccess = Boolean(res?.isSuccess || res?.ok);
    const data = res?.data || res || {};

    if (isSuccess) {
      return {
        ok: true,
        data: data?.data || data,
        message: res?.message || 'Folder renamed successfully',
      };
    }

    return {
      ok: false,
      error: res?.message || res?.error || 'Unable to rename folder.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'An error occurred while renaming folder.',
    };
  }
}

export default {
  normalizeDriveId,
  isMatchingDriveEvent,
  sanitizeFolderPath,
  buildFolderRequestKey,
  loadFolderTree,
  loadFolderContents,
  loadFolderStats,
  createFolderService,
  renameFolderService,
};
