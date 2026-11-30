import useDownloadsView from '../../../hooks/useDownloadsView';
import DownloadsSidebar from './DownloadsSidebar';
import DownloadsHeader from './DownloadsHeader';
import DownloadsContent from './DownloadsContent';
import './DownloadsLayout.css';

function DownloadsLayout() {
  const {
    items,
    stats,
    activeFilter,
    setActiveFilter,
    searchQuery,
    setSearchQuery,
  } = useDownloadsView();

  return (
    <div className="downloads-layout">
      {/* 1. Cột Trái: Khối Sidebar chọn đơn theo danh mục (chuẩn macOS Finder) */}
      <DownloadsSidebar
        activeFilter={activeFilter}
        onSelectFilter={setActiveFilter}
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
        />
      </div>
    </div>
  );
}

export default DownloadsLayout;
