/* eslint-disable react-refresh/only-export-components */
import { createContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import useLayout from '../hooks/useLayout';
import {
  confirmDownloadService,
  fetchDownloadsListService,
  retryExtractArchiveService,
} from '../services/downloadService';
import { connectEventsService, subscribeDownloadEvents } from '../services/eventsService';
import { resolveCoordinatorHostPort } from '../utils/cookieUtils';
import { formatFileSize } from '../utils/downloadUrlUtils';

export const DownloadContext = createContext(null);

/**
 * Format raw Coordinator job into standard frontend download item
 * @param {object} job
 * @returns {object}
 */
export function formatDownloadJob(job) {
  if (!job) return null;

  const rawState = String(job.state || job.status || '').toLowerCase();
  let status = 'downloading';
  if (rawState === 'completed') {
    status = 'completed';
  } else if (rawState === 'warning' || rawState === 'password_required' || rawState === 'video_decision') {
    status = 'warning';
  } else if (rawState === 'extracting') {
    status = 'extracting';
  } else if (rawState === 'converting') {
    status = 'converting';
  } else if (rawState === 'waiting' || rawState === 'downloaded' || rawState === 'waiting_convert') {
    status = 'waiting';
  } else if (rawState === 'failed' || rawState === 'error') {
    status = 'failed';
  } else if (rawState === 'cancelled') {
    status = 'cancelled';
  }

  // Bóc tách progress metadata (nếu job.progress là JSON snapshot object từ storage worker)
  let progressObj = {};
  if (job.progress && typeof job.progress === 'object') {
    progressObj = job.progress;
  } else if (typeof job.progress === 'string') {
    try {
      progressObj = JSON.parse(job.progress);
    } catch {
      // Ignore parse failure
    }
  }

  const downloadedBytes = Number(
    job.downloadedBytes ??
      job.downloaded_bytes ??
      progressObj.downloadedBytes ??
      progressObj.downloaded ??
      0
  );
  const totalBytes = Number(
    job.totalBytes ??
      job.total_bytes ??
      progressObj.totalBytes ??
      progressObj.total ??
      0
  );
  const speedBytes = Number(
    job.speedBytes ??
      job.speed_bytes ??
      progressObj.speedBytes ??
      progressObj.speed ??
      0
  );

  let progress = 0;
  if (totalBytes > 0) {
    progress = Math.min(100, Math.max(0, Math.round((downloadedBytes * 100) / totalBytes)));
  } else if (typeof progressObj.percent === 'number') {
    progress = Math.min(100, Math.max(0, Math.round(progressObj.percent)));
  } else if (typeof progressObj.progress === 'number') {
    progress = Math.min(100, Math.max(0, Math.round(progressObj.progress)));
  } else if (typeof job.progress === 'number') {
    progress = Math.min(100, Math.max(0, Math.round(job.progress)));
  }

  const fileName = job.filename || job.fileName || 'Archive Download';
  let fileType = 'archive';
  const ext = fileName.split('.').pop()?.toLowerCase();
  if (['mp4', 'mkv', 'avi', 'mov', 'webm'].includes(ext)) {
    fileType = 'video';
  } else if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) {
    fileType = 'image';
  }

  const speedStr = speedBytes > 0 ? `${formatFileSize(speedBytes)}/s` : '0 KB/s';

  let addedAt = Date.now();
  if (job.createdAt) {
    if (typeof job.createdAt === 'number') {
      addedAt = job.createdAt > 1e11 ? job.createdAt : job.createdAt * 1000;
    } else {
      const parsed = new Date(job.createdAt).getTime();
      if (!Number.isNaN(parsed)) addedAt = parsed;
    }
  }

  return {
    id: job.id || job.jobId || String(Date.now()),
    fileName,
    fileType,
    status,
    code: job.code || (job.error?.code) || (status === 'warning' ? 'PASSWORD_REQUIRED' : ''),
    message: job.message || job.error?.message || '',
    progress,
    speed: speedStr,
    downloadedSize: formatFileSize(downloadedBytes) || '0 B',
    totalSize: formatFileSize(totalBytes) || '',
    errorReason: job.error?.message || job.error || job.errorReason || '',
    isPaused: Boolean(job.isPaused),
    addedAt,
  };
}

export function DownloadProvider({ children }) {
  const { serverConfig, hasServerConnection, triggerNotification } = useLayout();
  const [downloads, setDownloads] = useState([]);
  const [isWidgetExpanded, setIsWidgetExpanded] = useState(false);
  const [isWidgetDismissed, setIsWidgetDismissed] = useState(false);

  const activeDownloads = useMemo(() => {
    return downloads.filter((item) => item.status === 'downloading');
  }, [downloads]);

  const activeCount = activeDownloads.length;

  const overallProgress = useMemo(() => {
    if (activeDownloads.length === 0) return 0;
    const sum = activeDownloads.reduce((acc, curr) => acc + (curr.progress || 0), 0);
    return Math.round(sum / activeDownloads.length);
  }, [activeDownloads]);

  // Synchronize downloads periodically with Coordinator if server connected
  const pollTimerRef = useRef(null);

  const pollDownloads = useCallback(async () => {
    if (!hasServerConnection) return;
    const { host, port } = resolveCoordinatorHostPort(serverConfig);
    if (!host || !port) return;

    try {
      const res = await fetchDownloadsListService(host, port);
      if (res.ok && Array.isArray(res.data)) {
        setDownloads((prev) => {
          const remoteMap = new Map();
          res.data.forEach((job) => {
            const formatted = formatDownloadJob(job);
            if (formatted) remoteMap.set(formatted.id, formatted);
          });

          // Merge with any local items
          const merged = [...prev];
          remoteMap.forEach((remoteItem, id) => {
            // Kiểm tra trùng theo ID hoặc theo fileName (nếu còn temp optimistic item)
            const idx = merged.findIndex(
              (m) =>
                m.id === id ||
                (m.id.startsWith('dl-') &&
                  m.fileName === remoteItem.fileName &&
                  m.status === 'downloading')
            );
            if (idx >= 0) {
              merged[idx] = { ...merged[idx], ...remoteItem, id: remoteItem.id };
            } else {
              merged.push(remoteItem);
            }
          });
          return merged;
        });
      }
    } catch {
      // Ignore polling errors
    } finally {
      // Polling completed
    }
  }, [hasServerConnection, serverConfig]);

  // Kết nối WebSocket /ws/events để nhận cập nhật download_event theo thời gian thực (phản hồi theo từng giây)
  useEffect(() => {
    if (!hasServerConnection) return;
    const { host, port } = resolveCoordinatorHostPort(serverConfig);
    if (!host || !port) return;

    connectEventsService(host, port);
    pollDownloads();
    const unsubscribe = subscribeDownloadEvents(() => {
      // Khi nhận bất kỳ download_event (progress, state_changed, created, updated)
      pollDownloads();
    });

    return () => {
      unsubscribe();
    };
  }, [hasServerConnection, serverConfig, pollDownloads]);

  useEffect(() => {
    if (activeCount > 0 && hasServerConnection) {
      pollTimerRef.current = setInterval(pollDownloads, 1000);
    } else {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    }

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [activeCount, hasServerConnection, pollDownloads]);

  const toggleWidgetExpanded = useCallback(() => {
    setIsWidgetExpanded((prev) => !prev);
  }, []);

  const collapseWidget = useCallback(() => {
    setIsWidgetExpanded(false);
  }, []);

  const expandWidget = useCallback(() => {
    setIsWidgetExpanded(true);
    setIsWidgetDismissed(false);
  }, []);

  const dismissWidget = useCallback(() => {
    setIsWidgetDismissed(true);
    setIsWidgetExpanded(false);
  }, []);

  const confirmDownload = useCallback(
    async (payload) => {
      const { host, port } = resolveCoordinatorHostPort(serverConfig);
      if (!host || !port) {
        triggerNotification?.({
          type: 'error',
          title: 'Server Unreachable',
          message: 'Coordinator server host or port is not configured.',
        });
        return { ok: false, error: 'Coordinator is not configured.' };
      }

      // Optimistic item creation
      const tempId = `dl-${Date.now()}`;
      const optimisticItem = {
        id: tempId,
        fileName: payload.fileName || 'Archive Download',
        fileType: 'archive',
        status: 'downloading',
        progress: 0,
        speed: '0 KB/s',
        downloadedSize: '0 B',
        totalSize: '',
        errorReason: '',
        isPaused: false,
        addedAt: Date.now(),
      };

      setDownloads((prev) => [optimisticItem, ...prev]);
      setIsWidgetDismissed(false);

      try {
        const res = await confirmDownloadService(host, port, payload);
        if (res.ok) {
          const job = res.data;
          const realId = job?.id || job?.jobId || job?.data?.id || job?.data?.jobId;
          if (realId) {
            setDownloads((prev) => {
              const updated = prev.map((item) =>
                item.id === tempId ? { ...item, id: realId } : item
              );
              return updated;
            });
          }
          // Lập tức fetch danh sách tác vụ chính thức từ Coordinator
          await pollDownloads();
          triggerNotification?.({
            type: 'success',
            title: 'Download Started',
            message: `Downloading ${payload.fileName || 'archive'} directly to target drive staging.`,
          });
          return { ok: true, data: job };
        }

        setDownloads((prev) =>
          prev.map((item) =>
            item.id === tempId
              ? { ...item, status: 'cancelled', errorReason: res.error || 'Dispatch failed' }
              : item
          )
        );
        triggerNotification?.({
          type: 'error',
          title: 'Download Failed',
          message: res.error || 'Unable to dispatch download task to storage worker.',
        });
        return { ok: false, error: res.error };
      } catch (err) {
        setDownloads((prev) =>
          prev.map((item) =>
            item.id === tempId
              ? { ...item, status: 'cancelled', errorReason: err.message || 'Connection failed' }
              : item
          )
        );
        return { ok: false, error: err.message };
      }
    },
    [serverConfig, triggerNotification, pollDownloads]
  );

  const retryExtract = useCallback(
    async (jobId, password) => {
      if (!hasServerConnection) {
        return { ok: false, error: 'No server connection' };
      }
      const { host, port } = resolveCoordinatorHostPort(serverConfig);
      if (!host || !port) {
        return { ok: false, error: 'Server configuration missing' };
      }

      // Cập nhật optimistic trạng thái UI sang 'extracting'
      setDownloads((prev) =>
        prev.map((item) =>
          item.id === jobId
            ? { ...item, status: 'extracting', errorReason: '' }
            : item
        )
      );

      try {
        const res = await retryExtractArchiveService(host, port, jobId, password);
        if (res.ok) {
          setTimeout(pollDownloads, 500);
          return { ok: true };
        }
        // Nếu thất bại ngay lập tức, poll lại trạng thái thực tế
        setTimeout(pollDownloads, 300);
        return { ok: false, error: res.error || 'Failed to retry extraction' };
      } catch (err) {
        setTimeout(pollDownloads, 300);
        return { ok: false, error: err.message || 'Error retrying extraction' };
      } finally {
        // Polling cleanup
      }
    },
    [hasServerConnection, serverConfig, pollDownloads]
  );

  const value = useMemo(
    () => ({
      downloads,
      activeDownloads,
      activeCount,
      overallProgress,
      isWidgetExpanded,
      isWidgetDismissed,
      toggleWidgetExpanded,
      collapseWidget,
      expandWidget,
      dismissWidget,
      confirmDownload,
      retryExtract,
      refreshDownloads: pollDownloads,
    }),
    [
      downloads,
      activeDownloads,
      activeCount,
      overallProgress,
      isWidgetExpanded,
      isWidgetDismissed,
      toggleWidgetExpanded,
      collapseWidget,
      expandWidget,
      dismissWidget,
      confirmDownload,
      retryExtract,
      pollDownloads,
    ]
  );

  return <DownloadContext.Provider value={value}>{children}</DownloadContext.Provider>;
}

export default DownloadProvider;
