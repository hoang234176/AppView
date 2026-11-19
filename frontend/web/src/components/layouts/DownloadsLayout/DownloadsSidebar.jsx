import DownloadIcon from '../../../assets/icons/DownloadIcon';
import CheckCircleIcon from '../../../assets/icons/CheckCircleIcon';
import XCircleIcon from '../../../assets/icons/XCircleIcon';
import MediaIcon from '../../../assets/icons/MediaIcon';
import ThumbnailIcon from '../../../assets/icons/ThumbnailIcon';
import FileArchiveIcon from '../../../assets/icons/FileArchiveIcon';
import CheckIcon from '../../../assets/icons/CheckIcon';
import './DownloadsSidebar.css';

function DownloadingArrowIcon({ className = '', ...props }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <line x1="12" y1="3" x2="12" y2="15" />
      <polyline points="8 11 12 15 16 11" />
      <path d="M4 19h16" />
    </svg>
  );
}

const STATUS_ITEMS = [
  { id: 'downloading', label: 'Downloading', Icon: DownloadingArrowIcon, statKey: 'downloading' },
  { id: 'completed', label: 'Completed', Icon: CheckCircleIcon, statKey: 'completed' },
  { id: 'cancelled', label: 'Cancelled', Icon: XCircleIcon, statKey: 'cancelled' },
];

const TYPE_ITEMS = [
  { id: 'video', label: 'Videos', Icon: MediaIcon, statKey: 'video' },
  { id: 'image', label: 'Photos', Icon: ThumbnailIcon, statKey: 'image' },
  { id: 'archive', label: 'Archives', Icon: FileArchiveIcon, statKey: 'archive' },
];

/**
 * Hộp kiểm Checkbox Squircle trực quan chuẩn macOS
 */
function CheckboxIndicator({ isChecked }) {
  return (
    <div
      className={`downloads-sidebar__checkbox ${isChecked ? 'downloads-sidebar__checkbox--checked' : ''}`}
      aria-hidden="true"
    >
      {isChecked && <CheckIcon className="downloads-sidebar__checkbox-icon" />}
    </div>
  );
}

/**
 * Từng hàng mục lọc trong Sidebar hỗ trợ chọn nhiều mục
 */
function SidebarNavItem({
  item,
  isSelected,
  count,
  onToggle,
}) {
  const { id, label, Icon } = item;

  return (
    <button
      type="button"
      className={`downloads-sidebar__item ${isSelected ? 'downloads-sidebar__item--active' : ''}`}
      onClick={() => onToggle(id)}
      role="checkbox"
      aria-checked={isSelected}
    >
      <div className="downloads-sidebar__item-left">
        <CheckboxIndicator isChecked={isSelected} />
        <Icon className="downloads-sidebar__item-icon" />
        <span className="downloads-sidebar__item-label">{label}</span>
      </div>
      <span className="downloads-sidebar__badge">{count}</span>
    </button>
  );
}

function DownloadsSidebar({
  selectedStatuses = [],
  selectedTypes = [],
  onToggleStatus,
  onToggleType,
  onClearAll,
  stats,
}) {
  const isAllActive = selectedStatuses.length === 0 && selectedTypes.length === 0;
  const hasActiveFilters = selectedStatuses.length > 0 || selectedTypes.length > 0;

  return (
    <aside className="downloads-sidebar" aria-label="Downloads Navigation">
      {/* 1. Header trên cùng của Sidebar - Chuẩn SidebarBrand AppView gốc */}
      <div className="downloads-sidebar__brand">
        <div className="downloads-sidebar__brand-left">
          <img
            src="/app_icon.png"
            alt="AppView Logo"
            className="downloads-sidebar__brand-logo"
            draggable="false"
          />
          <span className="downloads-sidebar__brand-title">AppView</span>
        </div>
      </div>

      <div className="downloads-sidebar__divider" role="separator" />

      {/* 2. Mục All Downloads */}
      <div className="downloads-sidebar__group">
        <button
          type="button"
          className={`downloads-sidebar__item ${isAllActive ? 'downloads-sidebar__item--active' : ''}`}
          onClick={onClearAll}
          role="checkbox"
          aria-checked={isAllActive}
        >
          <div className="downloads-sidebar__item-left">
            <CheckboxIndicator isChecked={isAllActive} />
            <DownloadIcon className="downloads-sidebar__item-icon" />
            <span className="downloads-sidebar__item-label">All Downloads</span>
          </div>
          <span className="downloads-sidebar__badge">{stats?.total ?? 0}</span>
        </button>
      </div>

      <div className="downloads-sidebar__divider" role="separator" />

      {/* 3. Nhóm Status (Multi-select) */}
      <div className="downloads-sidebar__group">
        <div className="downloads-sidebar__group-title">Status</div>
        {STATUS_ITEMS.map((item) => (
          <SidebarNavItem
            key={item.id}
            item={item}
            isSelected={selectedStatuses.includes(item.id)}
            count={stats?.[item.statKey] ?? 0}
            onToggle={onToggleStatus}
          />
        ))}
      </div>

      <div className="downloads-sidebar__divider" role="separator" />

      {/* 4. Nhóm File Types (Multi-select) */}
      <div className="downloads-sidebar__group">
        <div className="downloads-sidebar__group-title">File Types</div>
        {TYPE_ITEMS.map((item) => (
          <SidebarNavItem
            key={item.id}
            item={item}
            isSelected={selectedTypes.includes(item.id)}
            count={stats?.[item.statKey] ?? 0}
            onToggle={onToggleType}
          />
        ))}
      </div>

      {/* 5. Chân Sidebar: Nút Clear all filters ở dưới đáy với animation 2 chiều */}
      <div
        className={`downloads-sidebar__footer ${hasActiveFilters ? 'downloads-sidebar__footer--visible' : ''}`}
        aria-hidden={!hasActiveFilters}
      >
        <div className="downloads-sidebar__footer-inner">
          <button
            type="button"
            className="downloads-sidebar__clear-all-btn"
            onClick={onClearAll}
            title="Clear all filters"
            aria-label="Clear all filters"
            tabIndex={hasActiveFilters ? 0 : -1}
          >
            Clear all filters
          </button>
        </div>
      </div>
    </aside>
  );
}

export default DownloadsSidebar;
