import { useState, useMemo } from 'react';
import FileArchiveIcon from '../../../../assets/icons/FileArchiveIcon';
import MultiFileArchiveIcon from '../../../../assets/icons/MultiFileArchiveIcon';
import ArrowRightIcon from '../../../../assets/icons/ArrowRightIcon';
import DriveIcon from '../../../../assets/icons/DriveIcon';
import FolderPreviewIcon from '../../../../assets/icons/FolderPreviewIcon';
import EyeIcon from '../../../../assets/icons/EyeIcon';
import EyeOffIcon from '../../../../assets/icons/EyeOffIcon';
import { truncateMiddleToFit } from '../../../../utils/mediaUtils';
import { formatFileSize } from '../../../../utils/downloadUrlUtils';
import './Step3ArchiveDetails.css';

/**
 * Xử lý thông tin hiển thị đích đến (phân biệt giữa Drive và Folder)
 * @param {string} drive 
 * @param {Array<string>} pathSegments 
 * @returns {{ isDrive: boolean, display: string, full: string }}
 */
function resolveDestination(drive, pathSegments = []) {
  const isDrive = !pathSegments || pathSegments.length === 0;
  const segments = [drive, ...pathSegments].filter(Boolean);
  const full = segments.join(' / ') || drive || 'Default Location';
  const display = isDrive ? (drive || 'Root Drive') : pathSegments[pathSegments.length - 1];

  return {
    isDrive,
    display,
    full,
  };
}

/**
 * Step3ArchiveDetails - Giao diện xác nhận tải Archive chuẩn v2
 * 2 Card đứng song song (Nguồn và Đích) chiếm chiều cao, phân biệt Drive vs Folder
 * Kèm ô nhập Password có nút Eye bật/tắt hiển thị (Show / Hide)
 * Tuân thủ Quy tắc 1, 2, 7, 13, 14, 15, 16, 18 trong AGENTS.md
 */
export function Step3ArchiveDetails({
  selectedDrive = '',
  selectedPath = [],
  fileName = '',
  resolvedData = null,
  password = '',
  setPassword,
}) {
  const [showPassword, setShowPassword] = useState(false);

  const isMultipart = resolvedData?.archiveType === 'multipart' || (resolvedData?.partsCount || 1) > 1;
  const partsCount = resolvedData?.partsCount || 1;
  const rawFileName = fileName || resolvedData?.fileName || resolvedData?.filename || 'archive.zip';

  // Rút gọn tên file an toàn bằng canvas pixel measurement
  const truncatedFileName = useMemo(() => {
    return truncateMiddleToFit(rawFileName, 200);
  }, [rawFileName]);

  // Chuẩn hóa kích thước tệp
  const formattedSize = useMemo(() => {
    if (resolvedData?.fileSizeFormatted) return resolvedData.fileSizeFormatted;
    const bytes = resolvedData?.sizeBytes || resolvedData?.fileSizeBytes || 0;
    return formatFileSize(bytes);
  }, [resolvedData]);

  // Phân biệt Drive vs Folder
  const destination = useMemo(() => {
    return resolveDestination(selectedDrive, selectedPath);
  }, [selectedDrive, selectedPath]);

  return (
    <div className="step3-archive-container">
      {/* 2 Card đứng song song chiếm chiều cao cân xứng */}
      <div className="step3-archive-grid">
        {/* Card Nguồn: Tệp nén tải về */}
        <div className="step3-archive-card step3-archive-card--source">
          <div className="step3-archive-card__icon-zone" aria-hidden="true">
            {isMultipart ? (
              <MultiFileArchiveIcon className="step3-archive-card__source-icon" />
            ) : (
              <FileArchiveIcon className="step3-archive-card__source-icon" />
            )}
          </div>
          <div className="step3-archive-card__info-zone">
            <span className="step3-archive-card__name" title={rawFileName}>
              {truncatedFileName}
            </span>
            <div className="step3-archive-card__meta-row">
              {formattedSize && (
                <span className="step3-archive-card__size">{formattedSize}</span>
              )}
              {isMultipart && (
                <span className="step3-archive-card__badge">{partsCount} Parts</span>
              )}
            </div>
          </div>
        </div>

        {/* Biểu tượng mũi tên luồng ở giữa */}
        <div className="step3-archive-flow-arrow" aria-hidden="true">
          <ArrowRightIcon className="step3-archive-flow-arrow__icon" />
        </div>

        {/* Card Đích: Phân biệt rõ giữa Ổ đĩa (Drive) và Thư mục (Folder) */}
        <div className="step3-archive-card step3-archive-card--dest" title={destination.full}>
          <div className="step3-archive-card__icon-zone" aria-hidden="true">
            {destination.isDrive ? (
              <div className="step3-archive-card__drive-wrapper">
                <DriveIcon type={selectedDrive} className="step3-archive-card__drive-icon" />
              </div>
            ) : (
              <div className="step3-archive-card__folder-wrapper">
                <FolderPreviewIcon previews={[]} />
              </div>
            )}
          </div>
          <div className="step3-archive-card__info-zone">
            <span className="step3-archive-card__name" title={destination.full}>
              {destination.display}
            </span>
          </div>
        </div>
      </div>

      {/* Ô nhập Mật khẩu kèm nút Eye bật/tắt hiển thị */}
      <div className="step3-archive-password-box">
        <label htmlFor="archive-password-input" className="step3-archive-password-label">
          Archive Password (Optional)
        </label>
        <div className="step3-archive-password-input-wrapper">
          <input
            id="archive-password-input"
            type={showPassword ? 'text' : 'password'}
            autoComplete="off"
            spellCheck="false"
            className="step3-archive-password-input"
            placeholder="Enter archive password"
            value={password}
            onChange={(e) => setPassword?.(e.target.value)}
          />
          <button
            type="button"
            className="step3-archive-password-toggle-btn"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            title={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? (
              <EyeOffIcon className="step3-archive-password-toggle-icon" />
            ) : (
              <EyeIcon className="step3-archive-password-toggle-icon" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default Step3ArchiveDetails;
