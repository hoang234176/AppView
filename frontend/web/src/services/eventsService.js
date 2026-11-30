/**
 * Real-time Events Service (Singleton WebSocket Connection)
 * Tuân thủ Quy tắc 8, Quy tắc 13, Quy tắc 14 và Quy tắc 16 trong AGENTS.md.
 * 
 * Quản lý DUY NHẤT một kết nối WebSocket tới Coordinator (/ws/events),
 * tự động khôi phục kết nối (reconnect) và phân phối sự kiện cho toàn bộ ứng dụng:
 * - Filesystem Events: Tạo, xóa, đổi tên thư mục và tệp tin.
 * - Storage Info: Biến động dung lượng các ổ đĩa.
 * - Batch Job Progress: Tiến trình sao chép, di chuyển tệp tin ngầm.
 */

let activeSocket = null;
let reconnectTimer = null;
let activeHost = '';
let activePort = '';
let isExplicitlyClosed = false;

const filesystemListeners = new Set();
const storageListeners = new Set();
const batchProgressListeners = new Set();
const downloadEventListeners = new Set();

/**
 * Xây dựng URL WebSocket an toàn dựa trên giao thức hiện tại
 * @param {string} host
 * @param {string|number} port
 * @returns {string}
 */
function buildWebSocketUrl(host, port) {
  const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProtocol}//${String(host).trim()}:${String(port).trim()}/ws/events`;
}

/**
 * Phân tích dữ liệu JSON an toàn
 * @param {string} rawData
 * @returns {object|null}
 */
function safeParseJson(rawData) {
  try {
    return JSON.parse(rawData);
  } catch {
    return null;
  }
}

/**
 * Phát sự kiện tiến trình sao chép ngầm toàn cục cho Notification / Progress UI
 * @param {object} message
 */
function dispatchBatchProgressCustomEvent(message) {
  const job = message?.batchJob || message?.batch_job_progress;
  if (!job) return;

  window.dispatchEvent(
    new CustomEvent('folder-copying-progress', {
      detail: {
        id: job.id,
        name: job.target_name || job.source_name,
        targetName: job.target_name,
        sourceName: job.source_name,
        itemType: job.item_type || 'folder',
        destDrive: job.dest_drive,
        destPath: job.dest_folder,
        progress: typeof job.percent === 'number' ? job.percent : 0,
        status: job.status,
        totalBytes: job.total_bytes,
        copiedBytes: job.copied_bytes,
      },
    })
  );
}

/**
 * Phân phối dữ liệu tới danh sách subscriber an toàn
 * @param {Set<Function>} listeners
 * @param {*} data
 */
function notifySubscribers(listeners, data) {
  listeners.forEach((listener) => {
    try {
      listener(data);
    } catch (err) {
      console.error('[eventsService] Error in event listener callback:', err);
    }
  });
}

/**
 * Điều phối phân loại tin nhắn nhận được từ Coordinator WebSocket
 * @param {string} rawData
 */
function handleIncomingSocketMessage(rawData) {
  const message = safeParseJson(rawData);
  if (!message || typeof message !== 'object') return;

  const messageType = message.type;

  if (messageType === 'filesystem_event') {
    notifySubscribers(filesystemListeners, message.event || message);
  } else if (messageType === 'batch_job_progress') {
    dispatchBatchProgressCustomEvent(message);
    notifySubscribers(batchProgressListeners, message);
  } else if (messageType === 'storage.info' && Array.isArray(message?.storageInfo?.drives)) {
    notifySubscribers(storageListeners, message.storageInfo.drives);
  } else if (messageType === 'download_event') {
    notifySubscribers(downloadEventListeners, message.download || message);
  }
}

/**
 * Lên lịch kết nối lại tự động khi mất kết nối hoặc máy chủ khởi động lại
 * @param {string} host
 * @param {string|number} port
 * @param {number} delayMs
 */
function scheduleReconnect(host, port, delayMs = 2500) {
  if (isExplicitlyClosed) return;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
  }
  reconnectTimer = setTimeout(() => {
    connectEventsService(host, port);
  }, delayMs);
}

/**
 * Kết nối hoặc tái sử dụng kết nối WebSocket Singleton tới Coordinator
 * @param {string} host
 * @param {string|number} port
 */
export function connectEventsService(host, port) {
  const targetHost = String(host || '').trim();
  const targetPort = String(port || '').trim();

  if (!targetHost || !targetPort) return;

  // Nếu đã kết nối cùng host/port và socket đang hoạt động, không cần tạo mới
  if (
    activeSocket &&
    activeHost === targetHost &&
    activePort === targetPort &&
    (activeSocket.readyState === WebSocket.OPEN || activeSocket.readyState === WebSocket.CONNECTING)
  ) {
    return;
  }

  // Đóng socket cũ nếu đổi địa chỉ host/port
  if (activeSocket) {
    try {
      activeSocket.close();
    } catch {
      // Bỏ qua lỗi đóng socket cũ
    }
    activeSocket = null;
  }

  isExplicitlyClosed = false;
  activeHost = targetHost;
  activePort = targetPort;

  const wsUrl = buildWebSocketUrl(targetHost, targetPort);

  try {
    const ws = new WebSocket(wsUrl);
    activeSocket = ws;

    ws.onmessage = (event) => {
      handleIncomingSocketMessage(event.data);
    };

    ws.onclose = () => {
      if (!isExplicitlyClosed) {
        scheduleReconnect(targetHost, targetPort);
      }
    };

    ws.onerror = () => {
      try {
        ws.close();
      } catch {
        // Bỏ qua lỗi đóng
      }
    };
  } catch (err) {
    console.error('[eventsService] Failed to establish WebSocket connection:', err);
    scheduleReconnect(targetHost, targetPort);
  }
}

/**
 * Đóng kết nối WebSocket chủ động
 */
export function disconnectEventsService() {
  isExplicitlyClosed = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (activeSocket) {
    try {
      activeSocket.close();
    } catch {
      // Bỏ qua lỗi đóng
    }
    activeSocket = null;
  }
}

/**
 * Đăng ký lắng nghe sự kiện hệ thống tệp tin (filesystem_event)
 * @param {(event: object) => void} callback
 * @returns {() => void} Hàm hủy đăng ký (unsubscribe)
 */
export function subscribeFilesystemEvents(callback) {
  if (typeof callback !== 'function') return () => {};
  filesystemListeners.add(callback);
  return () => {
    filesystemListeners.delete(callback);
  };
}

/**
 * Đăng ký lắng nghe sự kiện biến động dung lượng ổ đĩa (storage.info)
 * @param {(drives: Array) => void} callback
 * @returns {() => void} Hàm hủy đăng ký (unsubscribe)
 */
export function subscribeStorageEvents(callback) {
  if (typeof callback !== 'function') return () => {};
  storageListeners.add(callback);
  return () => {
    storageListeners.delete(callback);
  };
}

/**
 * Đăng ký lắng nghe sự kiện tiến trình sao chép/di chuyển ngầm (batch_job_progress)
 * @param {(message: object) => void} callback
 * @returns {() => void} Hàm hủy đăng ký (unsubscribe)
 */
export function subscribeBatchProgress(callback) {
  if (typeof callback !== 'function') return () => {};
  batchProgressListeners.add(callback);
  return () => {
    batchProgressListeners.delete(callback);
  };
}

/**
 * Đăng ký lắng nghe sự kiện tải tệp tin theo thời gian thực (download_event)
 * @param {(event: { jobId: string, kind: string }) => void} callback
 * @returns {() => void} Hàm hủy đăng ký (unsubscribe)
 */
export function subscribeDownloadEvents(callback) {
  if (typeof callback !== 'function') return () => {};
  downloadEventListeners.add(callback);
  return () => {
    downloadEventListeners.delete(callback);
  };
}

export default {
  connectEventsService,
  disconnectEventsService,
  subscribeFilesystemEvents,
  subscribeStorageEvents,
  subscribeBatchProgress,
  subscribeDownloadEvents,
};
