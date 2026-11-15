import XCloseIcon from '../../../assets/icons/XCloseIcon';
import './MediaViewerCloseButton.css';

/**
 * MediaViewerCloseButton - Nút đóng độc lập dùng chung cho cả Image Viewer và Video Viewer
 * Tuân thủ Quy tắc 1 (CSS Scope Isolation), 7 (Pure SVG), 15 (Cursor default) và 16 (Component Decomposition)
 * @param {{ onClick: () => void, className?: string, title?: string }} props
 */
function MediaViewerCloseButton({ onClick, className = '', title = 'Close (Esc)' }) {
  return (
    <button
      type="button"
      className={`media-viewer-close-btn ${className}`.trim()}
      onClick={onClick}
      title={title}
      aria-label={title}
    >
      <XCloseIcon className="media-viewer-close-btn__icon" />
    </button>
  );
}

export default MediaViewerCloseButton;
