import DownloadIcon from '../../../assets/icons/DownloadIcon';
import SearchIcon from '../../../assets/icons/SearchIcon';
import './DownloadsHeader.css';

function DownloadsHeader({
  searchQuery,
  onSearchChange,
}) {
  return (
    <header className="downloads-header">
      <div className="downloads-header__left">
        {/* Khối viên thuốc icon Download thế chỗ nút < > */}
        <div className="downloads-header__icon-pill" aria-hidden="true">
          <DownloadIcon className="downloads-header__icon" />
        </div>

        {/* Tiêu đề trang phong cách macOS AppView */}
        <span className="downloads-header__title">Downloads</span>
      </div>

      <div className="downloads-header__right">
        {/* Thanh tìm kiếm bo tròn chuẩn SearchPill AppView */}
        <div className="downloads-header__search-pill" role="search">
          <SearchIcon className="downloads-header__search-icon" />
          <input
            type="text"
            className="downloads-header__search-input"
            placeholder="Search downloads..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search downloads"
          />
        </div>
      </div>
    </header>
  );
}

export default DownloadsHeader;
