import { useState, useMemo, useEffect } from 'react';
import useDownload from './useDownload';

export default function useDownloadsView() {
  const {
    downloads,
    refreshDownloads,
  } = useDownload();
  const items = downloads;

  useEffect(() => {
    refreshDownloads?.();
  }, [refreshDownloads]);
  // activeFilter: 'all' hoac id cua status / type duoc click chon (Single Selection chuan macOS)
  const [activeFilter, setActiveFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Tinh toan thong ke so luot gom ca cac nhanh con phan cap
  const stats = useMemo(() => {
    const waitingItems = items.filter((item) =>
      item.status === 'waiting' || item.status === 'downloaded'
    );
    const waitingExtract = waitingItems.filter((item) =>
      item.status === 'downloaded' || item.stage === 'extracting' || item.fileType === 'archive'
    ).length;
    const waitingConvert = waitingItems.filter((item) =>
      item.stage === 'converting' || item.waitingConvert || (item.fileType === 'video' && item.status !== 'downloaded')
    ).length;

    const warningItems = items.filter((item) => item.status === 'warning');
    const warningPassword = warningItems.filter((item) =>
      item.code === 'PASSWORD_REQUIRED' || item.code === 'WRONG_PASSWORD' || item.passwordRequired
    ).length;
    const warningQuality = warningItems.filter((item) =>
      item.code === 'VIDEO_DECISION' || item.code === 'QUALITY_REQUIRED' || item.videoScanState === 'decision'
    ).length;

    return {
      total: items.length,
      downloading: items.filter((item) => item.status === 'downloading').length,
      waiting: waitingItems.length,
      waiting_extract: waitingExtract,
      waiting_convert: waitingConvert,
      warning: warningItems.length,
      warning_password: warningPassword,
      warning_quality: warningQuality,
      extracting: items.filter((item) => item.status === 'extracting').length,
      converting: items.filter((item) => item.status === 'converting').length,
      completed: items.filter((item) => item.status === 'completed').length,
      failed: items.filter((item) => item.status === 'failed').length,
      cancelled: items.filter((item) => item.status === 'cancelled').length,
      video: items.filter((item) => item.fileType === 'video').length,
      image: items.filter((item) => item.fileType === 'image').length,
      archive: items.filter((item) => item.fileType === 'archive').length,
    };
  }, [items]);

  // Loc danh sach theo dung muc activeFilter va Search Query, sap xep moi nhat o tren dau
  const filteredItems = useMemo(() => {
    return items
      .filter((item) => {
        // Filter by activeFilter
        if (activeFilter && activeFilter !== 'all') {
          if (activeFilter === 'waiting') {
            if (item.status !== 'waiting' && item.status !== 'downloaded') return false;
          } else if (activeFilter === 'waiting_extract') {
            const isMatch = (item.status === 'waiting' || item.status === 'downloaded') &&
              (item.status === 'downloaded' || item.stage === 'extracting' || item.fileType === 'archive');
            if (!isMatch) return false;
          } else if (activeFilter === 'waiting_convert') {
            const isMatch = (item.status === 'waiting' || item.status === 'downloaded') &&
              (item.stage === 'converting' || item.waitingConvert || item.fileType === 'video');
            if (!isMatch) return false;
          } else if (activeFilter === 'warning') {
            if (item.status !== 'warning') return false;
          } else if (activeFilter === 'warning_password') {
            const isMatch = item.status === 'warning' &&
              (item.code === 'PASSWORD_REQUIRED' || item.code === 'WRONG_PASSWORD' || item.passwordRequired);
            if (!isMatch) return false;
          } else if (activeFilter === 'warning_quality') {
            const isMatch = item.status === 'warning' &&
              (item.code === 'VIDEO_DECISION' || item.code === 'QUALITY_REQUIRED' || item.videoScanState === 'decision');
            if (!isMatch) return false;
          } else if (['video', 'image', 'archive'].includes(activeFilter)) {
            if (item.fileType !== activeFilter) return false;
          } else {
            // Statuses: downloading, extracting, converting, completed, failed, cancelled
            if (item.status !== activeFilter) return false;
          }
        }

        // Filter by search query
        if (searchQuery.trim()) {
          const query = searchQuery.trim().toLowerCase();
          return item.fileName.toLowerCase().includes(query);
        }
        return true;
      })
      .sort((a, b) => b.addedAt - a.addedAt);
  }, [items, activeFilter, searchQuery]);

  return {
    items: filteredItems,
    stats,
    activeFilter,
    setActiveFilter,
    searchQuery,
    setSearchQuery,
  };
}
