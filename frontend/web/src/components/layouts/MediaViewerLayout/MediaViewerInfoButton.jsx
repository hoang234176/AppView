import InfoCircleIcon from '../../../assets/icons/InfoCircleIcon';
import './MediaViewerInfoButton.css';

/**
 * MediaViewerInfoButton - Nút xem thông tin (Get Info) dùng chung cho cả Image Viewer và Video Viewer
 * Tuân thủ Quy tắc 1 (CSS Scope Isolation), 7 (Pure SVG), 14 (100% English UI), 15 (Cursor default) và 16 (Component Decomposition)
 * @param {{ onClick: (e: any) => void, className?: string, title?: string }} props
 */
function MediaViewerInfoButton({ onClick, className = '', title = 'Get Info (Cmd+I)' }) {
  return (
    <button
      type="button"
      className={`media-viewer-info-btn ${className}`.trim()}
      onClick={onClick}
      title={title}
      aria-label={title}
    >
      <InfoCircleIcon className="media-viewer-info-btn__icon" />
    </button>
  );
}

export default MediaViewerInfoButton;
