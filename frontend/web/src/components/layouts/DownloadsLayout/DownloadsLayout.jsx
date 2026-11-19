import useDownloadsView from '../../../hooks/useDownloadsView';
import DownloadsSidebar from './DownloadsSidebar';
import DownloadsHeader from './DownloadsHeader';
import DownloadsContent from './DownloadsContent';
import './DownloadsLayout.css';

function DownloadsLayout() {
  const {
    items,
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
  } = useDownloadsView();

  return (
    <div className="downloads-layout">
      {/* 1. Cột Trái: Khối Sidebar bo góc 16px hỗ trợ chọn nhiều mục trực quan */}
      <DownloadsSidebar
        selectedStatuses={selectedStatuses}
        selectedTypes={selectedTypes}
        onToggleStatus={toggleStatus}
        onToggleType={toggleType}
        onClearAll={clearAllFilters}
        stats={stats}
      />

      {/* 2. Cột Phải: Khối hiển thị chính gồm Header & Danh sách tệp tải */}
      <div className="downloads-main">
        <DownloadsHeader
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
        />
        <DownloadsContent
          items={items}
          onPauseResume={handlePauseResume}
          onCancel={handleCancel}
          onRetry={handleRetry}
          onRemove={handleRemove}
        />
      </div>
    </div>
  );
}

export default DownloadsLayout;
