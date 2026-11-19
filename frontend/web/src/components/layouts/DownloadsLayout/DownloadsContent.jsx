import { useMemo } from 'react';
import DownloadIcon from '../../../assets/icons/DownloadIcon';
import DownloadItemRow from './DownloadItemRow';
import './DownloadsContent.css';

/**
 * Định dạng nhãn hiển thị cho nhóm thời gian:
 * - Today (Hôm nay)
 * - Yesterday (Hôm qua)
 * - Thứ trong tuần (Monday, Tuesday... trong 7 ngày gần nhất)
 * - Ngày tháng / Năm (November 12 hoặc October 25, 2025)
 * Tuân thủ Quy tắc tách hàm con (Function Decomposition & Extensibility)
 */
function formatDateGroupLabel(timestamp) {
  if (!timestamp) return 'Earlier';

  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return 'Earlier';

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneDayMs = 86400000;
  const itemDayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

  const diffDays = Math.round((todayStart - itemDayStart) / oneDayMs);

  if (diffDays === 0) {
    return 'Today';
  }
  if (diffDays === 1) {
    return 'Yesterday';
  }
  if (diffDays > 1 && diffDays < 7) {
    return date.toLocaleDateString('en-US', { weekday: 'long' });
  }

  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

/**
 * Trả về mã khóa định danh cho từng ngày (YYYY-MM-DD)
 */
function getDateGroupKey(timestamp) {
  if (!timestamp) return 'earlier';
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return 'earlier';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Gom tất cả các tệp tải vào một danh sách duy nhất, ngắt dòng phân cách theo ngày
 */
function groupItemsByDate(items) {
  if (!Array.isArray(items) || items.length === 0) return [];

  const groupsMap = new Map();

  for (const item of items) {
    const timestamp = item.addedAt || item.completedAt || Date.now();
    const groupKey = getDateGroupKey(timestamp);

    if (!groupsMap.has(groupKey)) {
      groupsMap.set(groupKey, {
        key: groupKey,
        label: formatDateGroupLabel(timestamp),
        items: [],
      });
    }

    groupsMap.get(groupKey).items.push(item);
  }

  return Array.from(groupsMap.values());
}

/**
 * Khối ngắt dòng tĩnh theo mốc ngày kèm thanh divider (không dùng nút thu gọn/mở rộng)
 */
function DateGroupSection({
  group,
  onPauseResume,
  onCancel,
  onRetry,
  onRemove,
}) {
  const { label, items } = group;

  return (
    <div className="downloads-date-group">
      <div className="downloads-date-group__header" aria-label={`Downloads on ${label}`}>
        <span className="downloads-date-group__title">{label}</span>
      </div>

      <div className="downloads-list" role="list">
        {items.map((item) => (
          <DownloadItemRow
            key={item.id}
            item={item}
            onPauseResume={onPauseResume}
            onCancel={onCancel}
            onRetry={onRetry}
            onRemove={onRemove}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * DownloadsContent - Khung danh sách tải xếp chung, ngắt dòng theo thời gian
 */
function DownloadsContent({
  items,
  onPauseResume,
  onCancel,
  onRetry,
  onRemove,
}) {
  // Gom nhóm tệp theo ngày tháng tự động
  const dateGroups = useMemo(() => groupItemsByDate(items), [items]);

  return (
    <main className="downloads-content">
      <div className="downloads-content__inner">
        {dateGroups.length === 0 ? (
          <div className="downloads-empty-state">
            <div className="downloads-empty-state__icon-box">
              <DownloadIcon className="downloads-empty-state__icon" />
            </div>
            <h2 className="downloads-empty-state__title">No Downloads Found</h2>
            <p className="downloads-empty-state__desc">
              No files match your current filter. Downloaded files and active tasks will appear here.
            </p>
          </div>
        ) : (
          <div className="downloads-date-groups-wrapper">
            {dateGroups.map((group) => (
              <DateGroupSection
                key={group.key}
                group={group}
                onPauseResume={onPauseResume}
                onCancel={onCancel}
                onRetry={onRetry}
                onRemove={onRemove}
              />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

export default DownloadsContent;
