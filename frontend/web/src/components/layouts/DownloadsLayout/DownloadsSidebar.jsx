import { useState } from 'react';
import DownloadIcon from '../../../assets/icons/DownloadIcon';
import CheckCircleIcon from '../../../assets/icons/CheckCircleIcon';
import XCircleIcon from '../../../assets/icons/XCircleIcon';
import AlertCircleIcon from '../../../assets/icons/AlertCircleIcon';
import MediaIcon from '../../../assets/icons/MediaIcon';
import ThumbnailIcon from '../../../assets/icons/ThumbnailIcon';
import FileArchiveIcon from '../../../assets/icons/FileArchiveIcon';
import TreeChevronIcon from '../../../assets/icons/TreeChevronIcon';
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

function WaitingClockIcon({ className = '', ...props }) {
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
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function ExtractingIcon({ className = '', ...props }) {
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
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" />
      <line x1="12" y1="12" x2="12" y2="16" />
      <polyline points="9 13 12 10 15 13" />
    </svg>
  );
}

function ConvertingIcon({ className = '', ...props }) {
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
      <path d="M4 12v-3a3 3 0 0 1 3-3h13" />
      <polyline points="16 2 20 6 16 10" />
      <path d="M20 12v3a3 3 0 0 1-3 3H4" />
      <polyline points="8 22 4 18 8 14" />
    </svg>
  );
}

function KeyIcon({ className = '', ...props }) {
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
      <circle cx="7.5" cy="15.5" r="4.5" />
      <path d="M21 2l-9.6 9.6" />
      <path d="M15.5 7.5l2.5 2.5" />
    </svg>
  );
}

function QualitySlidersIcon({ className = '', ...props }) {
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
      <line x1="4" y1="21" x2="4" y2="14" />
      <line x1="4" y1="10" x2="4" y2="3" />
      <line x1="12" y1="21" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12" y2="3" />
      <line x1="20" y1="21" x2="20" y2="16" />
      <line x1="20" y1="12" x2="20" y2="3" />
      <line x1="1" y1="14" x2="7" y2="14" />
      <line x1="9" y1="8" x2="15" y2="8" />
      <line x1="17" y1="16" x2="23" y2="16" />
    </svg>
  );
}

function CancelledStopIcon({ className = '', ...props }) {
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
      <circle cx="12" cy="12" r="10" />
      <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
    </svg>
  );
}

const STATUS_ITEMS = [
  {
    id: 'downloading',
    label: 'Downloading',
    Icon: DownloadingArrowIcon,
    statKey: 'downloading',
  },
  {
    id: 'waiting',
    label: 'Waiting',
    Icon: WaitingClockIcon,
    statKey: 'waiting',
    children: [
      { id: 'waiting_extract', label: 'Waiting to Extract', Icon: ExtractingIcon, statKey: 'waiting_extract' },
      { id: 'waiting_convert', label: 'Waiting to Convert', Icon: ConvertingIcon, statKey: 'waiting_convert' },
    ],
  },
  {
    id: 'warning',
    label: 'Warning',
    Icon: AlertCircleIcon,
    statKey: 'warning',
    children: [
      { id: 'warning_password', label: 'Password Required', Icon: KeyIcon, statKey: 'warning_password' },
      { id: 'warning_quality', label: 'Select Convert Quality', Icon: QualitySlidersIcon, statKey: 'warning_quality' },
    ],
  },
  {
    id: 'extracting',
    label: 'Extracting',
    Icon: ExtractingIcon,
    statKey: 'extracting',
  },
  {
    id: 'converting',
    label: 'Converting',
    Icon: ConvertingIcon,
    statKey: 'converting',
  },
  {
    id: 'completed',
    label: 'Completed',
    Icon: CheckCircleIcon,
    statKey: 'completed',
  },
  {
    id: 'failed',
    label: 'Failed',
    Icon: XCircleIcon,
    statKey: 'failed',
  },
  {
    id: 'cancelled',
    label: 'Cancelled',
    Icon: CancelledStopIcon,
    statKey: 'cancelled',
  },
];

const TYPE_ITEMS = [
  { id: 'video', label: 'Videos', Icon: MediaIcon, statKey: 'video' },
  { id: 'image', label: 'Photos', Icon: ThumbnailIcon, statKey: 'image' },
  { id: 'archive', label: 'Archives', Icon: FileArchiveIcon, statKey: 'archive' },
];

/**
 * Từng hàng mục điều hướng trong Sidebar (Single Selection chuẩn macOS)
 */
function SidebarNavItem({
  item,
  isActive = false,
  count,
  onSelect,
  hasChildren = false,
  isExpanded = false,
  onToggleExpand,
  isChild = false,
}) {
  const { id, label, Icon } = item;

  return (
    <div
      className={`downloads-sidebar__item ${isActive ? 'downloads-sidebar__item--active' : ''} ${isChild ? 'downloads-sidebar__item--child' : ''}`}
      onClick={() => onSelect?.(id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          onSelect?.(id);
        }
      }}
    >
      <div className="downloads-sidebar__item-left">
        {/* Cột 1: Mũi tên expand/collapse ở đầu dòng hoặc spacer căn thẳng hàng */}
        {hasChildren ? (
          <button
            type="button"
            className={`downloads-sidebar__chevron ${isExpanded ? 'downloads-sidebar__chevron--expanded' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand?.();
            }}
            aria-label={isExpanded ? 'Collapse' : 'Expand'}
            tabIndex={-1}
          >
            <TreeChevronIcon className="downloads-sidebar__chevron-icon" />
          </button>
        ) : isChild ? (
          <span className="downloads-sidebar__child-indent" aria-hidden="true" />
        ) : (
          <span className="downloads-sidebar__chevron-spacer" aria-hidden="true" />
        )}

        <Icon className="downloads-sidebar__item-icon" />
        <span className="downloads-sidebar__item-label">{label}</span>
      </div>
      <span className="downloads-sidebar__badge">{count}</span>
    </div>
  );
}

function DownloadsSidebar({
  activeFilter = 'all',
  onSelectFilter,
  stats,
}) {
  const [expandedGroups, setExpandedGroups] = useState(['waiting', 'warning']);

  const toggleGroupExpand = (groupId) => {
    setExpandedGroups((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId]
    );
  };

  const isAllActive = activeFilter === 'all';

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
        <div
          className={`downloads-sidebar__item ${isAllActive ? 'downloads-sidebar__item--active' : ''}`}
          onClick={() => onSelectFilter?.('all')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              onSelectFilter?.('all');
            }
          }}
        >
          <div className="downloads-sidebar__item-left">
            <DownloadIcon className="downloads-sidebar__item-icon" />
            <span className="downloads-sidebar__item-label">All Downloads</span>
          </div>
          <span className="downloads-sidebar__badge">{stats?.total ?? 0}</span>
        </div>
      </div>

      <div className="downloads-sidebar__divider" role="separator" />

      {/* 3. Nhóm Status (Single-select) phân cấp cây */}
      <div className="downloads-sidebar__group">
        <div className="downloads-sidebar__group-title">Status</div>
        {STATUS_ITEMS.map((item) => {
          const hasChildren = Array.isArray(item.children) && item.children.length > 0;
          const isExpanded = expandedGroups.includes(item.id);

          return (
            <div key={item.id} className="downloads-sidebar__tree-node">
              <SidebarNavItem
                item={item}
                isActive={activeFilter === item.id}
                count={stats?.[item.statKey] ?? 0}
                onSelect={onSelectFilter}
                hasChildren={hasChildren}
                isExpanded={isExpanded}
                onToggleExpand={() => toggleGroupExpand(item.id)}
              />

              {/* Nhóm mục con thụt lề khi mở rộng */}
              {hasChildren && isExpanded && (
                <div className="downloads-sidebar__sub-group">
                  {item.children.map((child) => (
                    <SidebarNavItem
                      key={child.id}
                      item={child}
                      isActive={activeFilter === child.id}
                      count={stats?.[child.statKey] ?? 0}
                      onSelect={onSelectFilter}
                      isChild={true}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="downloads-sidebar__divider" role="separator" />

      {/* 4. Nhóm File Types (Single-select) */}
      <div className="downloads-sidebar__group">
        <div className="downloads-sidebar__group-title">File Types</div>
        {TYPE_ITEMS.map((item) => (
          <SidebarNavItem
            key={item.id}
            item={item}
            isActive={activeFilter === item.id}
            count={stats?.[item.statKey] ?? 0}
            onSelect={onSelectFilter}
          />
        ))}
      </div>
    </aside>
  );
}

export default DownloadsSidebar;
