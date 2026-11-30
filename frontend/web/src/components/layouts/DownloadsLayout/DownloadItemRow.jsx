import { useState, useCallback } from 'react';
import FoldedDocIcon from '../../../assets/icons/FoldedDocIcon';
import CheckCircleIcon from '../../../assets/icons/CheckCircleIcon';
import XCircleIcon from '../../../assets/icons/XCircleIcon';
import XCloseIcon from '../../../assets/icons/XCloseIcon';
import TrashIcon from '../../../assets/icons/TrashIcon';
import AlertCircleIcon from '../../../assets/icons/AlertCircleIcon';
import EyeIcon from '../../../assets/icons/EyeIcon';
import EyeOffIcon from '../../../assets/icons/EyeOffIcon';
import useDownload from '../../../hooks/useDownload';
import './DownloadItemRow.css';

function DownloadItemRow({ item }) {
  const {
    id,
    fileName,
    fileType,
    status,
    code = '',
    message = '',
    progress = 0,
    speed = '0 KB/s',
    downloadedSize = '',
    totalSize = '',
    errorReason = '',
    isPaused = false,
  } = item;

  const { retryExtract } = useDownload();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Xử lý gửi lệnh giải nén lại kèm mật khẩu
  const handleExtractSubmit = useCallback(async () => {
    if (!password.trim() || isSubmitting) return;
    const pwd = password.trim();
    setIsSubmitting(true);
    try {
      const res = await retryExtract(id, pwd);
      if (!res?.ok) {
        setPassword('');
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [id, password, isSubmitting, retryExtract]);

  // Hỗ trợ gõ Enter trong ô mật khẩu để gửi lệnh giải nén
  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleExtractSubmit();
      }
    },
    [handleExtractSubmit]
  );

  // Icon đại diện cho loại tệp (Tờ giấy gấp góc macOS chứa biểu tượng định dạng)
  const renderTypeIcon = () => {
    return <FoldedDocIcon type={fileType} className="download-row__type-icon" />;
  };

  // Nhóm thanh tiến trình kèm phần trăm ở phía sau
  const renderProgressBar = () => {
    if (status !== 'downloading' && status !== 'extracting' && status !== 'converting') {
      return null;
    }

    const isExtracting = status === 'extracting';
    const isConverting = status === 'converting';
    const displayProgress = isExtracting || isConverting ? (progress || 100) : Math.min(Math.max(progress, 0), 100);

    return (
      <div className="download-row__progress-group" aria-hidden="true">
        <div className="download-row__progress-track">
          <div
            className={`download-row__progress-fill ${isPaused ? 'download-row__progress-fill--paused' : ''} ${isExtracting ? 'download-row__progress-fill--extracting' : ''} ${isConverting ? 'download-row__progress-fill--converting' : ''}`}
            style={{ width: `${displayProgress}%` }}
          />
        </div>
        <span className="download-row__progress-percent">
          {displayProgress}%
        </span>
      </div>
    );
  };

  // Trạng thái và mô tả chi tiết
  const renderMeta = () => {
    if (status === 'downloading') {
      return (
        <div className="download-row__meta-split">
          <span className={`download-row__meta-speed ${isPaused ? 'download-row__meta-text--paused' : ''}`}>
            {isPaused ? 'Paused' : speed}
          </span>
          <span className="download-row__meta-size">
            <span className="download-row__meta-size-downloaded">{downloadedSize} of </span>
            <span className="download-row__meta-size-total">{totalSize}</span>
          </span>
        </div>
      );
    }

    if (status === 'completed') {
      return (
        <span className="download-row__meta-text download-row__meta-text--success">
          <CheckCircleIcon className="download-row__status-icon" />
          Completed • {totalSize}
        </span>
      );
    }

    if (status === 'waiting' || status === 'downloaded') {
      const waitLabel = (item.stage === 'converting' || item.waitingConvert)
        ? 'Waiting to convert video...'
        : 'Downloaded • Waiting to extract...';
      return (
        <span className="download-row__meta-text download-row__meta-speed">
          {waitLabel}{totalSize ? ` • ${totalSize}` : ''}
        </span>
      );
    }

    if (status === 'extracting') {
      const extractingLabel = fileType === 'archive' ? 'Extracting archive...' : 'Extracting and checking video...';
      return (
        <span className="download-row__meta-text download-row__meta-speed">
          {extractingLabel}{totalSize ? ` • ${totalSize}` : ''}
        </span>
      );
    }

    if (status === 'converting') {
      return (
        <span className="download-row__meta-text download-row__meta-speed">
          Converting video...{totalSize ? ` • ${totalSize}` : ''}
        </span>
      );
    }

    if (status === 'warning') {
      let warningText = message || 'Action required.';
      if (code === 'WRONG_PASSWORD') {
        warningText = 'Incorrect password. Please re-enter.';
      } else if (code === 'PASSWORD_REQUIRED') {
        warningText = 'Password required to extract.';
      } else if (code === 'VIDEO_DECISION' || code === 'QUALITY_REQUIRED') {
        warningText = 'Select convert quality to continue.';
      }
      return (
        <span className="download-row__meta-text download-row__meta-text--warning">
          <AlertCircleIcon className="download-row__status-icon" />
          Warning: {warningText}{totalSize ? ` • ${totalSize}` : ''}
        </span>
      );
    }

    if (status === 'failed') {
      return (
        <span className="download-row__meta-text download-row__meta-text--danger">
          <XCircleIcon className="download-row__status-icon" />
          Failed • {errorReason || 'Download or extraction failed'} • {totalSize}
        </span>
      );
    }

    // Cancelled
    return (
      <span className="download-row__meta-text download-row__meta-text--danger">
        <XCloseIcon className="download-row__status-icon" />
        Cancelled • {errorReason || 'Cancelled by user'} • {totalSize}
      </span>
    );
  };

  return (
    <div className={`download-row download-row--${status}`}>
      {/* Icon squircle phân loại */}
      <div className={`download-row__icon-wrapper download-row__icon-wrapper--${status}`}>
        {renderTypeIcon()}
      </div>

      {/* Thông tin chi tiết giữa hàng */}
      <div className="download-row__body">
        <div className="download-row__header">
          <span className="download-row__filename" title={fileName}>
            {fileName}
          </span>
        </div>

        {/* Thanh tiến trình kẹp giữa kèm phần trăm ở phía sau */}
        {renderProgressBar()}

        <div className="download-row__info">
          {renderMeta()}
        </div>

        {/* Khung nhập mật khẩu giải nén khi cảnh báo yêu cầu/sai mật khẩu */}
        {status === 'warning' && (code === 'PASSWORD_REQUIRED' || code === 'WRONG_PASSWORD' || (!code && !item.videoScanState)) && (
          <div className="download-row__password-box">
            <div className="download-row__password-input-wrapper">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="off"
                spellCheck="false"
                className={`download-row__password-input ${code === 'WRONG_PASSWORD' ? 'download-row__password-input--error' : ''}`}
                placeholder={code === 'WRONG_PASSWORD' ? 'Incorrect password. Enter new password' : 'Enter archive password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isSubmitting}
              />
              <button
                type="button"
                className="download-row__password-toggle-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
                tabIndex={-1}
              >
                {showPassword ? (
                  <EyeOffIcon className="download-row__password-toggle-icon" />
                ) : (
                  <EyeIcon className="download-row__password-toggle-icon" />
                )}
              </button>
            </div>
            <button
              type="button"
              className="download-row__extract-btn"
              onClick={handleExtractSubmit}
              disabled={isSubmitting || !password.trim()}
            >
              {isSubmitting ? 'Extracting...' : 'Extract'}
            </button>
          </div>
        )}
      </div>

      {/* Nút hành động ở ngoài cùng bên phải (UI only) */}
      <div className="download-row__actions">
        <button
          type="button"
          className="download-row__action-btn"
          title="Cancel"
          aria-label="Cancel"
        >
          <XCloseIcon className="download-row__btn-icon" />
        </button>
        <button
          type="button"
          className="download-row__action-btn download-row__action-btn--danger"
          title="Delete"
          aria-label="Delete"
        >
          <TrashIcon className="download-row__btn-icon" />
        </button>
      </div>
    </div>
  );
}

export default DownloadItemRow;
