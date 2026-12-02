import RotateIcon from '../../../assets/icons/RotateIcon';
import './MediaViewerRotateButton.css';

/**
 * MediaViewerRotateButton - Nút xoay ảnh 90 độ dùng chung cho Media Viewer
 * Tuân thủ Quy tắc 1 (CSS Scope Isolation), 7 (Pure SVG), 14 (100% English UI), 15 (Cursor default) và 16 (Component Decomposition)
 * @param {{ onClick: (e: any) => void, className?: string, title?: string }} props
 */
function MediaViewerRotateButton({ onClick, className = '', title = 'Rotate' }) {
  return (
    <button
      type="button"
      className={`media-viewer-rotate-btn ${className}`.trim()}
      onClick={onClick}
      title={title}
      aria-label={title}
    >
      <RotateIcon className="media-viewer-rotate-btn__icon" />
    </button>
  );
}

export default MediaViewerRotateButton;
