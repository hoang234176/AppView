import { useState, useMemo, useEffect } from 'react';
import useLayout from './useLayout';
import { resolveCoordinatorHostPort } from '../utils/cookieUtils';
import { loadFolderStats } from '../services/folderService';

const MIN_DELAY_MS = 200;

/**
 * Custom Hook tính toán dung lượng thư mục khi người dùng chọn Sort by Size
 * Tuân thủ Quy tắc 8, 9, 10 của frontend/web/AGENTS.md
 *
 * @param {{
 *   rawFolders: Array,
 *   activeDrive: string,
 *   sortBy: string,
 * }} params
 * @returns {{
 *   folderSizes: Record<string, number>,
 *   isLoadingSizes: boolean,
 * }}
 */
export default function useFolderSizes({ rawFolders = [], activeDrive = 'SSD', sortBy = 'kind' }) {
  const { hasServerConnection, serverConfig, triggerNotification } = useLayout();
  // Bộ nhớ đệm kích thước thư mục trong phiên: `${drive}:${path}` -> sizeInBytes
  const [folderSizes, setFolderSizes] = useState({});

  // Lắng nghe sự kiện kích thước thư mục vừa hoàn thành từ tiến trình sao chép để cập nhật ngay lập tức vào cache
  useEffect(() => {
    const handleFolderSizeCached = (e) => {
      const { drive, path, size } = e.detail || {};
      if (drive && path && typeof size === 'number') {
        const itemKey = `${drive}:${path}`;
        setFolderSizes((prev) => ({
          ...prev,
          [itemKey]: size,
        }));
      }
    };

    window.addEventListener('folder-size-cached', handleFolderSizeCached);
    return () => {
      window.removeEventListener('folder-size-cached', handleFolderSizeCached);
    };
  }, []);

  // Kiểm tra toàn bộ thư mục hiển thị đã có kích thước trong bộ nhớ chưa
  const isAllSizesReady = useMemo(() => {
    if (sortBy !== 'size' || !Array.isArray(rawFolders) || rawFolders.length === 0) {
      return true;
    }
    return rawFolders.every((f) => {
      const itemKey = `${activeDrive}:${f.path}`;
      return typeof folderSizes[itemKey] === 'number';
    });
  }, [sortBy, rawFolders, activeDrive, folderSizes]);

  useEffect(() => {
    if (isAllSizesReady) return;
    if (!hasServerConnection) return;

    const { host, port } = resolveCoordinatorHostPort(serverConfig);
    if (!host || !port) return;

    const missingFolders = rawFolders.filter((f) => {
      const itemKey = `${activeDrive}:${f.path}`;
      return typeof folderSizes[itemKey] !== 'number';
    });

    if (missingFolders.length === 0) return;

    let isCancelled = false;

    // Thực hiện tác vụ bất đồng bộ tuân thủ đầy đủ try...catch...finally (Quy tắc 8 & 9)
    const fetchFolderSizes = async () => {
      try {
        // Thời gian đệm tối thiểu 200ms để chống chớp giật giao diện
        const minDelayPromise = new Promise((resolve) => setTimeout(resolve, MIN_DELAY_MS));

        const fetchPromises = missingFolders.map(async (f) => {
          try {
            const res = await loadFolderStats(host, port, {
              drive: activeDrive,
              path: f.path,
            });
            if (res.ok && res.stats) {
              return { key: `${activeDrive}:${f.path}`, size: Number(res.stats.total_size) || 0 };
            }
          } catch {
            // Dự phòng kích thước 0 cho từng mục riêng lẻ nếu có lỗi mạng
          } finally {
            // Hoàn tất lấy kích thước thư mục đơn
          }
          return { key: `${activeDrive}:${f.path}`, size: 0 };
        });

        const [results] = await Promise.all([Promise.all(fetchPromises), minDelayPromise]);

        if (isCancelled) return;

        setFolderSizes((prev) => {
          const next = { ...prev };
          results.forEach(({ key, size }) => {
            next[key] = size;
          });
          return next;
        });
      } catch (err) {
        if (!isCancelled) {
          triggerNotification?.({
            type: 'error',
            title: 'Folder Size Calculation Error',
            message: err.message || 'An error occurred while calculating folder sizes.',
          });

          // Gán giá trị 0 cho các thư mục gặp lỗi để hoàn tất và mở khóa giao diện
          setFolderSizes((prev) => {
            const next = { ...prev };
            missingFolders.forEach((f) => {
              const itemKey = `${activeDrive}:${f.path}`;
              if (typeof next[itemKey] !== 'number') {
                next[itemKey] = 0;
              }
            });
            return next;
          });
        }
      } finally {
        // Hoàn nguyên trạng thái, đảm bảo không treo chờ
      }
    };

    fetchFolderSizes();

    return () => {
      isCancelled = true;
    };
  }, [isAllSizesReady, hasServerConnection, serverConfig, rawFolders, activeDrive, folderSizes, triggerNotification]);

  // Trạng thái loading: chỉ kích hoạt khi sortBy === 'size' và chưa nạp đủ dung lượng thư mục
  const isLoadingSizes = sortBy === 'size' && !isAllSizesReady;

  return {
    folderSizes,
    isLoadingSizes,
  };
}
