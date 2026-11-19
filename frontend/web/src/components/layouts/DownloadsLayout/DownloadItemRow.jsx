import FoldedDocIcon from '../../../assets/icons/FoldedDocIcon';
import FolderOpenIcon from '../../../assets/icons/FolderOpenIcon';
import PauseIcon from '../../../assets/icons/PauseIcon';
import PlayIcon from '../../../assets/icons/PlayIcon';
import RefreshIcon from '../../../assets/icons/RefreshIcon';
import TrashIcon from '../../../assets/icons/TrashIcon';
import XCloseIcon from '../../../assets/icons/XCloseIcon';
import CheckCircleIcon from '../../../assets/icons/CheckCircleIcon';
import XCircleIcon from '../../../assets/icons/XCircleIcon';
import './DownloadItemRow.css';

function DownloadItemRow({
  item,
  onPauseResume,
  onCancel,
  onRetry,
  onRemove,
}) {
  const {
    id,
    fileName,
    fileType,
    status,
    progress = 0,
    speed = '0 KB/s',
    downloadedSize = '',
    totalSize = '',
    errorReason = '',
    isPaused = false,
  } = item;

  // Icon đại diện cho loại tệp (Tờ giấy gấp góc macOS chứa biểu tượng định dạng)
  const renderTypeIcon = () => {
    return <FoldedDocIcon type={fileType} className="download-row__type-icon" />;
  };

  // Nhóm thanh tiến trình kèm phần trăm ở phía sau
  const renderProgressBar = () => {
    if (status !== 'downloading') {
      return null;
    }

    return (
      <div className="download-row__progress-group" aria-hidden="true">
        <div className="download-row__progress-track">
          <div
            className={`download-row__progress-fill ${isPaused ? 'download-row__progress-fill--paused' : ''}`}
            style={{ width: `${Math.min(Math.max(progress, 0), 100)}%` }}
          />
        </div>
        <span className="download-row__progress-percent">
          {progress}%
        </span>
      </div>
    );
  };

  // Trạng thái và mô tả chi tiết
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

    // Cancelled / Failed
    return (
      <span className="download-row__meta-text download-row__meta-text--danger">
        <XCircleIcon className="download-row__status-icon" />
        Cancelled • {errorReason || 'Download failed'} • {totalSize}
      </span>
    );
  };

  // Cụm nút thao tác bên phải
  const renderActions = () => {
    if (status === 'downloading') {
      return (
        <div className="download-row__actions">
          <button
            type="button"
            className="download-row__action-btn"
            onClick={() => onPauseResume(id)}
            title={isPaused ? 'Resume download' : 'Pause download'}
            aria-label={isPaused ? 'Resume download' : 'Pause download'}
          >
            {isPaused ? (
              <PlayIcon className="download-row__btn-icon" />
            ) : (
              <PauseIcon className="download-row__btn-icon" />
            )}
          </button>
          <button
            type="button"
            className="download-row__action-btn download-row__action-btn--danger"
            onClick={() => onCancel(id)}
            title="Cancel download"
            aria-label="Cancel download"
          >
            <XCloseIcon className="download-row__btn-icon" />
          </button>
        </div>
      );
    }

    if (status === 'completed') {
      return (
        <div className="download-row__actions">
          <button
            type="button"
            className="download-row__action-btn"
            onClick={() => {}}
            title="Reveal in folder"
            aria-label="Reveal in folder"
          >
            <FolderOpenIcon className="download-row__btn-icon" />
          </button>
          <button
            type="button"
            className="download-row__action-btn"
            onClick={() => onRemove(id)}
            title="Remove from list"
            aria-label="Remove from list"
          >
            <TrashIcon className="download-row__btn-icon" />
          </button>
        </div>
      );
    }

    // Cancelled
    return (
      <div className="download-row__actions">
        <button
          type="button"
          className="download-row__action-btn"
          onClick={() => onRetry(id)}
          title="Retry download"
          aria-label="Retry download"
        >
          <RefreshIcon className="download-row__btn-icon" />
        </button>
        <button
          type="button"
          className="download-row__action-btn"
          onClick={() => onRemove(id)}
          title="Remove from list"
          aria-label="Remove from list"
        >
          <TrashIcon className="download-row__btn-icon" />
        </button>
      </div>
    );
  };

  return (
    <div className={`download-row download-row--${status}`}>
      {/* Icon squircle phân loại */}
      <div className={`download-row__icon-wrapper download-row__icon-wrapper--${status}`}>
        {renderTypeIcon()}
      </div>

      {/* Thông tin chi tiết giữa hàng */}
      <div className="download-row__body">
        <div className="download-row__header">
          <span className="download-row__filename" title={fileName}>
            {fileName}
          </span>
        </div>

        {/* Thanh tiến trình kẹp giữa kèm phần trăm ở phía sau */}
        {renderProgressBar()}

        <div className="download-row__info">
          {renderMeta()}
        </div>
      </div>

      {/* Cụm nút hành động */}
      {renderActions()}
    </div>
  );
}

export default DownloadItemRow;
