import {
  copyFolderApi,
  copyPictureApi,
  copyVideoApi,
  copyBatchApi,
  moveFolderApi,
  movePictureApi,
  moveVideoApi,
  moveBatchApi,
  deleteFolderApi,
  deletePictureApi,
  deleteVideoApi,
  deleteBatchApi,
} from '../api/itemActionApi';

/**
 * Item Action Service (Business Logic & Operation Dispatcher)
 * Tuân thủ Quy tắc 8, 13, 14, 16 trong AGENTS.md.
 * 
 * Đảm nhận toàn bộ nghiệp vụ kiểm tra ràng buộc, điều phối sao chép,
 * di chuyển, giải quyết xung đột và xóa tệp tin (thư mục, ảnh, video, hàng loạt).
 */

/**
 * Phân giải cấu hình hàm xóa và nhãn hiển thị theo loại tệp tin
 * @param {string} type - 'folder' | 'picture' | 'video' | 'batch'
 * @returns {{ typeLabel: string, deleteFn: Function }}
 */
export function resolveDeleteItemConfig(type) {
  if (type === 'picture') {
    return { typeLabel: 'Picture', deleteFn: deletePictureApi };
  }
  if (type === 'video') {
    return { typeLabel: 'Video', deleteFn: deleteVideoApi };
  }
  if (type === 'batch') {
    return { typeLabel: 'Items', deleteFn: deleteBatchApi };
  }
  return { typeLabel: 'Folder', deleteFn: deleteFolderApi };
}

/**
 * Điều phối gọi API xóa đơn mục hoặc xóa hàng loạt
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16
 * @param {{ host: string, port: string|number, targetInfo: object }} params
 * @returns {Promise<{ ok: boolean, data?: object, message?: string, error?: string }>}
 */
export async function executeDeleteRequest({ host, port, targetInfo }) {
  try {
    let res;
    if (targetInfo.isBatch) {
      const payload = {
        drive: targetInfo.drive,
        items: (targetInfo.items || []).map((it) => ({
          path: it.path,
          type: it.type,
        })),
      };
      res = await deleteBatchApi(host, port, payload);
    } else {
      const { deleteFn } = resolveDeleteItemConfig(targetInfo.type);
      res = await deleteFn(host, port, {
        drive: targetInfo.drive,
        path: targetInfo.path,
      });
    }

    const isSuccess = Boolean(res?.isSuccess || res?.ok);
    const data = res?.data || res || {};

    if (isSuccess) {
      return {
        ok: true,
        data: data?.data || data,
        message: res?.message || 'Deleted successfully',
      };
    }

    return {
      ok: false,
      error: res?.message || res?.error || 'Error executing delete request.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error executing delete request.',
    };
  } finally {
    // Hoàn tất chu kỳ gọi API xóa
  }
}

/**
 * Điều phối gọi API sao chép hoặc di chuyển đơn lẻ (thư mục, ảnh, video)
 * Tuân thủ Quy tắc 8 (try...catch...finally)
 * @param {string} host
 * @param {string|number} port
 * @param {{ isCut: boolean, itemType: string, payload: object }} params
 * @returns {Promise<{ ok: boolean, isConflict?: boolean, conflictItem?: string, conflictData?: object, data?: object, message?: string, error?: string }>}
 */
export async function executeSingleItemOperation(host, port, { isCut, itemType, payload }) {
  try {
    let res;
    if (isCut) {
      if (itemType === 'picture') res = await movePictureApi(host, port, payload);
      else if (itemType === 'video') res = await moveVideoApi(host, port, payload);
      else res = await moveFolderApi(host, port, payload);
    } else {
      if (itemType === 'picture') res = await copyPictureApi(host, port, payload);
      else if (itemType === 'video') res = await copyVideoApi(host, port, payload);
      else res = await copyFolderApi(host, port, payload);
    }

    const isSuccess = Boolean(res?.isSuccess || res?.ok);
    const data = res?.data || res || {};

    if (isSuccess) {
      return {
        ok: true,
        data: data?.data || data,
        message: res?.message || 'Operation completed successfully',
      };
    }

    // Check conflict (HTTP 409 or ITEM_CONFLICT)
    const isConflict = res?.code === 'ITEM_CONFLICT' || res?.status === 'conflict' || res?.isConflict;
    if (isConflict) {
      return {
        ok: false,
        isConflict: true,
        conflictItem: data?.conflict_item || data?.ConflictItem || payload.name,
        conflictData: data,
        error: res?.message || 'Item already exists in destination.',
      };
    }

    return {
      ok: false,
      error: res?.message || res?.error || 'Error executing item operation.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error executing item operation.',
    };
  } finally {
    // Hoàn tất chu kỳ gọi API đơn mục
  }
}

/**
 * Điều phối gọi API sao chép hoặc di chuyển hàng loạt
 * Tuân thủ Quy tắc 8 (try...catch...finally)
 * @param {string} host
 * @param {string|number} port
 * @param {{ isCut: boolean, batchPayload: object }} params
 * @returns {Promise<{ ok: boolean, isConflict?: boolean, conflictItem?: string, conflictData?: object, data?: object, message?: string, error?: string }>}
 */
export async function executeBatchItemOperation(host, port, { isCut, batchPayload }) {
  try {
    const res = isCut
      ? await moveBatchApi(host, port, batchPayload)
      : await copyBatchApi(host, port, batchPayload);

    const isSuccess = Boolean(res?.isSuccess || res?.ok);
    const data = res?.data || res || {};

    if (isSuccess) {
      return {
        ok: true,
        data: data?.data || data,
        message: res?.message || 'Batch operation completed successfully',
      };
    }

    const isConflict = res?.code === 'ITEM_CONFLICT' || res?.status === 'conflict' || res?.isConflict;
    if (isConflict) {
      return {
        ok: false,
        isConflict: true,
        conflictItem: data?.conflict_item || data?.ConflictItem,
        conflictData: data,
        error: res?.message || 'An item already exists in destination.',
      };
    }

    return {
      ok: false,
      error: res?.message || res?.error || 'Error communicating with server.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Error communicating with server.',
    };
  } finally {
    // Hoàn tất chu kỳ gọi API hàng loạt
  }
}

/**
 * Kiểm tra các ràng buộc vị trí khi di chuyển hàng loạt (chặn di chuyển vào chính nó hoặc cùng thư mục)
 * Tuân thủ Quy tắc 16 (Validation Helper)
 * @param {{ copiedItems: Array, srcDrive: string, targetDestDrive: string, targetDestPath: string }} params
 * @returns {{ valid: boolean, warningTitle?: string, warningMessage?: string }}
 */
export function validateBatchMoveConstraints({ copiedItems, srcDrive, targetDestDrive, targetDestPath }) {
  if (String(srcDrive).toLowerCase() !== String(targetDestDrive).toLowerCase()) {
    return { valid: true };
  }
  const cleanDest = String(targetDestPath || '').trim().replace(/^\/+|\/+$/g, '');

  for (const item of (copiedItems || [])) {
    const itemPath = String(item?.path || item?.srcPath || '').trim().replace(/^\/+|\/+$/g, '');
    const itemParent = itemPath.includes('/') ? itemPath.substring(0, itemPath.lastIndexOf('/')) : '';

    if (itemParent === cleanDest) {
      return {
        valid: false,
        warningTitle: 'Same Location',
        warningMessage: 'Source and destination are the same.',
      };
    }

    if (item?.type === 'folder' && (cleanDest === itemPath || cleanDest.startsWith(itemPath + '/'))) {
      return {
        valid: false,
        warningTitle: 'Circular Move',
        warningMessage: 'Cannot move a folder into itself or its subfolder.',
      };
    }
  }

  return { valid: true };
}

/**
 * Xác thực tính hợp lệ của hành động xung đột tại vị trí cha
 * Tuân thủ Quy tắc 16 (Validation Helper)
 * @param {boolean} isSameFolder
 * @param {string} resolution - 'replace' | 'merge' | 'keep_both'
 * @returns {{ valid: boolean, title?: string, message?: string }}
 */
export function validateConflictAction(isSameFolder, resolution) {
  if (isSameFolder && resolution !== 'keep_both') {
    const actionLabel = resolution === 'replace' ? 'replace' : 'merge';
    return {
      valid: false,
      title: `Cannot ${resolution === 'replace' ? 'Replace' : 'Merge'}`,
      message: `Cannot ${actionLabel} a folder with itself in the same location.`,
    };
  }
  return { valid: true };
}

/**
 * Tạo payload cho yêu cầu giải quyết xung đột
 * @param {object} conflictData
 * @param {string} resolution
 * @returns {object}
 */
export function buildConflictPayload(conflictData, resolution) {
  return {
    src_drive: conflictData.srcDrive,
    src_path: conflictData.srcPath,
    dest_drive: conflictData.destDrive,
    dest_path: conflictData.destPath,
    type: conflictData.type || 'folder',
    resolution,
  };
}

/**
 * Xác định tiêu đề thông báo lỗi khi thao tác xung đột thất bại
 * @param {boolean} isCut
 * @param {string} resolution
 * @returns {string}
 */
export function resolveConflictFailedTitle(isCut, resolution) {
  if (isCut) return 'Move Failed';
  if (resolution === 'replace') return 'Replace Failed';
  if (resolution === 'merge') return 'Merge Failed';
  return 'Copy Failed';
}

export default {
  resolveDeleteItemConfig,
  executeDeleteRequest,
  executeSingleItemOperation,
  executeBatchItemOperation,
  validateBatchMoveConstraints,
  validateConflictAction,
  buildConflictPayload,
  resolveConflictFailedTitle,
};
