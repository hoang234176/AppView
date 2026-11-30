import { useState, useEffect, useCallback } from 'react';
import useLayout from './useLayout';
import { resolveCoordinatorHostPort } from '../utils/cookieUtils';
import { loadStorageDrivesService } from '../services/serverService';
import { connectEventsService, subscribeStorageEvents } from '../services/eventsService';

/**
 * Định dạng dung lượng Byte sang chuỗi hiển thị dễ đọc (B, KB, MB, GB, TB)
 * @param {number} bytes
 * @returns {string}
 */
export function formatStorageBytes(bytes) {
  if (bytes == null || isNaN(bytes) || bytes < 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1000 && idx < units.length - 1) {
    val /= 1000;
    idx++;
  }
  return `${val >= 100 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

// Bộ nhớ chia sẻ dữ liệu ổ đĩa giữa các component
let cachedDrives = [];
const driveListeners = new Set();

function updateSharedDrives(nextDrives) {
  if (!Array.isArray(nextDrives)) return;
  cachedDrives = nextDrives;
  driveListeners.forEach((listener) => {
    try {
      listener(nextDrives);
    } catch {
      // Bỏ qua lỗi nếu component đã unmount
    }
  });
}

/**
 * Chọn ổ đĩa khả dụng ưu tiên HDD > SSD > Ổ đầu tiên đang mount
 * @param {Array} drivesList
 * @returns {string|null}
 */
export function getPreferredActiveDriveId(drivesList) {
  if (!Array.isArray(drivesList) || drivesList.length === 0) return null;

  const isMounted = (d) => d && d.available !== false && (d.totalBytes > 0 || d.usedPercent > 0);

  const hdd = drivesList.find((d) => d.id?.toUpperCase() === 'HDD' || d.displayName?.toUpperCase() === 'HDD');
  const ssd = drivesList.find((d) => d.id?.toUpperCase() === 'SSD' || d.displayName?.toUpperCase() === 'SSD');

  if (hdd && isMounted(hdd)) {
    return hdd.id;
  }
  if (ssd && isMounted(ssd)) {
    return ssd.id;
  }
  const anyMounted = drivesList.find(isMounted);
  if (anyMounted) {
    return anyMounted.id;
  }
  return drivesList[0]?.id || 'SSD';
}

/**
 * Custom Hook kết nối Coordinator API & Real-time WebSocket để lấy thông số ổ đĩa
 */
export default function useStorageDrives() {
  const { serverConfig, hasServerConnection, triggerNotification } = useLayout();
  const [drives, setDrives] = useState(cachedDrives);
  const [isLoading, setIsLoading] = useState(false);

  // Đăng ký listener lắng nghe cập nhật danh sách ổ đĩa dùng chung
  useEffect(() => {
    driveListeners.add(setDrives);
    return () => {
      driveListeners.delete(setDrives);
    };
  }, []);

  // Phân giải host và port của Server từ session state (Quy tắc 9)
  const getCoordinatorHostPort = useCallback(() => {
    return resolveCoordinatorHostPort(serverConfig);
  }, [serverConfig]);

  // Nạp snapshot dữ liệu ban đầu qua REST API (Quy tắc 8, 13)
  const fetchStorageDrives = useCallback(async () => {
    if (!hasServerConnection) return;
    const { host, port } = getCoordinatorHostPort();
    if (!host || !port) return;

    try {
      const res = await loadStorageDrivesService(host, port);
      if (res.ok && Array.isArray(res.drives)) {
        updateSharedDrives(res.drives);
        setDrives(res.drives);
      } else if (!res.ok) {
        triggerNotification({
          type: 'error',
          title: 'Storage Error',
          message: res.error || 'Unable to retrieve storage drive information.',
        });
      }
    } catch (err) {
      triggerNotification({
        type: 'error',
        title: 'Storage Error',
        message: err.message || 'Unable to retrieve storage drive information.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [hasServerConnection, getCoordinatorHostPort, triggerNotification]);

  // Lắng nghe sự kiện biến động dung lượng qua eventsService (/ws/events) và khởi tạo snapshot
  useEffect(() => {
    if (!hasServerConnection) return;

    let isMounted = true;
    const { host, port } = getCoordinatorHostPort();
    if (!host || !port) return;

    connectEventsService(host, port);

    const unsubscribe = subscribeStorageEvents((incomingDrives) => {
      if (isMounted && Array.isArray(incomingDrives)) {
        updateSharedDrives(incomingDrives);
        setDrives(incomingDrives);
      }
    });

    const initStorageData = async () => {
      try {
        const res = await loadStorageDrivesService(host, port);
        if (isMounted && res.ok && Array.isArray(res.drives)) {
          updateSharedDrives(res.drives);
          setDrives(res.drives);
        } else if (isMounted && !res.ok) {
          triggerNotification({
            type: 'error',
            title: 'Storage Error',
            message: res.error || 'Unable to retrieve storage drive information.',
          });
        }
      } catch (err) {
        if (isMounted) {
          triggerNotification({
            type: 'error',
            title: 'Storage Error',
            message: err.message || 'Unable to retrieve storage drive information.',
          });
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    // Gọi API nạp dữ liệu snapshot ban đầu
    void initStorageData();

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [hasServerConnection, getCoordinatorHostPort, triggerNotification]);

  return {
    drives,
    isLoading,
    refetchDrives: fetchStorageDrives,
  };
}
