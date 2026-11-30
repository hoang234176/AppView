import { useMemo } from 'react';
import DriveIcon from '../../../../assets/icons/DriveIcon';
import FolderIcon from '../../../../assets/icons/FolderIcon';
import ChevronRight from '../../../../assets/icons/ChevronRight';
import './DestinationBreadcrumbPath.css';

/**
 * Thanh hiển thị đường dẫn thư mục trực quan chuẩn macOS Path Bar
 * Tuân thủ Quy tắc 1 (Scope Isolation), Quy tắc 14 (100% English) và Quy tắc 16
 */
export function DestinationBreadcrumbPath({
  hasServerConnection,
  selectedDrive,
  selectedPath = [],
}) {
  const currentItems = useMemo(() => {
    if (!hasServerConnection || !selectedDrive) return [];
    return [
      { id: 'level-drive', type: 'drive', label: selectedDrive },
      ...selectedPath.map((name, i) => ({ id: `level-${i + 1}`, type: 'folder', label: name })),
    ];
  }, [hasServerConnection, selectedDrive, selectedPath]);

  return (
    <div className="destination-breadcrumb-bar">
      {!hasServerConnection || !selectedDrive ? (
        <span className="destination-breadcrumb-fallback">
          {!hasServerConnection ? 'Server Disconnected' : 'No Drive Selected'}
        </span>
      ) : (
        currentItems.map((item, idx) => (
          <span
            key={item.id}
            className={`destination-breadcrumb-item ${
              idx === currentItems.length - 1 ? 'destination-breadcrumb-item--target' : ''
            }`}
          >
            {idx > 0 && <ChevronRight className="destination-breadcrumb-chevron" />}
            {item.type === 'drive' ? (
              <DriveIcon className="destination-breadcrumb-icon" />
            ) : (
              <FolderIcon className="destination-breadcrumb-icon" />
            )}
            <span className="destination-breadcrumb-text">{item.label}</span>
          </span>
        ))
      )}
    </div>
  );
}

export default DestinationBreadcrumbPath;
