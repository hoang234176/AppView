import DriveIcon from '../../../../assets/icons/DriveIcon';
import FolderIcon from '../../../../assets/icons/FolderIcon';
import ChevronRight from '../../../../assets/icons/ChevronRight';
import './SaveDestinationSummary.css';

/**
 * Hiển thị dòng đường dẫn lưu tóm tắt gọn gàng cho Bước 3
 * Thay thế cho cụm 3 cột duyệt Miller columns cồng kềnh
 * Tuân thủ Quy tắc 1 (BEM Scope), Quy tắc 14 (100% English) và Quy tắc 16
 */
export function SaveDestinationSummary({ selectedDrive, selectedPath = [] }) {
  const pathDisplay = [selectedDrive, ...selectedPath].filter(Boolean);

  return (
    <div className="save-dest-summary">
      <span className="save-dest-summary__label">Save Destination:</span>
      <div className="save-dest-summary__badges">
        {pathDisplay.length === 0 ? (
          <span className="save-dest-summary__fallback">No destination selected</span>
        ) : (
          pathDisplay.map((segment, idx) => (
            <span key={idx} className="save-dest-summary__item">
              {idx > 0 && <ChevronRight className="save-dest-summary__chevron" />}
              {idx === 0 ? (
                <DriveIcon className="save-dest-summary__icon" />
              ) : (
                <FolderIcon className="save-dest-summary__icon" />
              )}
              <span className="save-dest-summary__text">{segment}</span>
            </span>
          ))
        )}
      </div>
    </div>
  );
}

export default SaveDestinationSummary;
