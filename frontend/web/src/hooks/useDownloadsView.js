import { useState, useMemo } from 'react';

export default function useDownloadsView() {
  const [items, setItems] = useState([]);
  // selectedStatuses: mang cac status duoc tick chon (e.g. ['downloading', 'completed'])
  const [selectedStatuses, setSelectedStatuses] = useState([]);
  // selectedTypes: mang cac type duoc tick chon (e.g. ['video', 'image', 'archive'])
  const [selectedTypes, setSelectedTypes] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Tinh toan thong ke so luot
  const stats = useMemo(() => {
    return {
      total: items.length,
      downloading: items.filter((item) => item.status === 'downloading').length,
      completed: items.filter((item) => item.status === 'completed').length,
      cancelled: items.filter((item) => item.status === 'cancelled').length,
      video: items.filter((item) => item.fileType === 'video').length,
      image: items.filter((item) => item.fileType === 'image').length,
      archive: items.filter((item) => item.fileType === 'archive').length,
    };
  }, [items]);

  // Loc danh sach theo da chon (multi-select) va Search Query, sap xep moi nhat o tren dau
  const filteredItems = useMemo(() => {
    return items
      .filter((item) => {
        // Filter by selected statuses (neu rong la All statuses)
        if (selectedStatuses.length > 0 && !selectedStatuses.includes(item.status)) {
          return false;
        }
        // Filter by selected types (neu rong la All types)
        if (selectedTypes.length > 0 && !selectedTypes.includes(item.fileType)) {
          return false;
        }
        // Filter by search query
        if (searchQuery.trim()) {
          const query = searchQuery.trim().toLowerCase();
          return item.fileName.toLowerCase().includes(query);
        }
        return true;
      })
      .sort((a, b) => b.addedAt - a.addedAt);
  }, [items, selectedStatuses, selectedTypes, searchQuery]);

  // Handlers loc da chon
  const toggleStatus = (statusId) => {
    if (statusId === 'all') {
      setSelectedStatuses([]);
      return;
    }

    setSelectedStatuses((prev) => {
      if (prev.includes(statusId)) {
        return prev.filter((s) => s !== statusId);
      }
      return [...prev, statusId];
    });
  };

  const toggleType = (typeId) => {
    if (typeId === 'all') {
      setSelectedTypes([]);
      return;
    }

    setSelectedTypes((prev) => {
      if (prev.includes(typeId)) {
        return prev.filter((t) => t !== typeId);
      }
      return [...prev, typeId];
    });
  };

  const clearAllFilters = () => {
    setSelectedStatuses([]);
    setSelectedTypes([]);
  };

  // Handlers thao tac UI item
  const handlePauseResume = (id) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id === id && item.status === 'downloading') {
          return {
            ...item,
            isPaused: !item.isPaused,
            speed: !item.isPaused ? '0 KB/s' : '4.5 MB/s',
          };
        }
        return item;
      })
    );
  };

  const handleCancel = (id) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          return {
            ...item,
            status: 'cancelled',
            errorReason: 'Cancelled by user',
          };
        }
        return item;
      })
    );
  };

  const handleRetry = (id) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          return {
            ...item,
            status: 'downloading',
            progress: 0,
            speed: '3.2 MB/s',
            errorReason: undefined,
            isPaused: false,
          };
        }
        return item;
      })
    );
  };

  const handleRemove = (id) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  return {
    items: filteredItems,
    stats,
    selectedStatuses,
    selectedTypes,
    toggleStatus,
    toggleType,
    clearAllFilters,
    searchQuery,
    setSearchQuery,
    handlePauseResume,
    handleCancel,
    handleRetry,
    handleRemove,
  };
}
