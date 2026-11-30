/**
 * Central API Configuration & Dispatcher
 * Quản lý tập trung các biến API: Endpoints, Methods và Timeouts bằng hằng số VIẾT HOA.
 * Các hàm xử lý nghiệp vụ được phân tách theo từng module chức năng:
 * - serverApi: Kết nối máy chủ Coordinator và danh sách ổ đĩa lưu trữ
 * - cookieApi: Xác thực, cập nhật, lưu trữ và đọc cookie MXH
 * - folderApi: Cây thư mục, nội dung thư mục, thống kê và quản lý thư mục
 * - itemActionApi: Các thao tác tệp tin (sao chép, di chuyển, xóa đơn lẻ và hàng loạt)
 * - mediaApi: Tải dữ liệu nhị phân hình ảnh (Blob)
 */

// 1. ENDPOINTS VIẾT HOA
export const HEALTH_CHECK_API = '/health';
export const VERIFY_COOKIES_API = '/api/v1/cookies/verify';
export const UPDATE_COOKIES_API = '/api/v1/cookies/update';
export const SAVE_COOKIES_API = '/api/v1/cookies/save';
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
export const CREATE_DOWNLOAD_API = '/api/v1/download';
export const PREVIEW_DOWNLOAD_API = '/api/v1/download/preview';
export const PROBE_DOWNLOAD_V2_API = '/api/v2/download/probe';
export const CONFIRM_DOWNLOAD_V2_API = '/api/v2/download/confirm';
export const DOWNLOADS_V2_API = '/api/v2/download';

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
export const DEFAULT_PREVIEW_DOWNLOAD_TIMEOUT_MS = 60000;

// 4. IMPORT & RE-EXPORT CÁC MODULE API CHỨC NĂNG
import { checkCoordinatorHealth, getStorageDrivesApi } from './serverApi';
import {
  verifyCookiesApi,
  updateCookiesApi,
  saveCookiesApi,
} from './cookieApi';
import {
  getFolderTreeApi,
  getFolderContentsApi,
  getFolderStatsApi,
  createFolderApi,
  renameFolderApi,
} from './folderApi';
import {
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
} from './itemActionApi';
import { fetchImageBlobApi } from './mediaApi';
import { probeDownloadUrlApi } from './downloadApi';

export {
  checkCoordinatorHealth,
  getStorageDrivesApi,
  verifyCookiesApi,
  updateCookiesApi,
  saveCookiesApi,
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
  fetchImageBlobApi,
  probeDownloadUrlApi,
};

export default {
  HEALTH_CHECK_API,
  STORAGE_DRIVES_API,
  VERIFY_COOKIES_API,
  UPDATE_COOKIES_API,
  SAVE_COOKIES_API,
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
  checkCoordinatorHealth,
  getStorageDrivesApi,
  verifyCookiesApi,
  updateCookiesApi,
  saveCookiesApi,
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
  fetchImageBlobApi,
  probeDownloadUrlApi,
};
