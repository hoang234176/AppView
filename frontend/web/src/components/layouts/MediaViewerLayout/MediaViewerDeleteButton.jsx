import TrashIcon from '../../../assets/icons/TrashIcon';
import './MediaViewerDeleteButton.css';

/**
 * MediaViewerDeleteButton - Nút xóa tệp đang xem dùng chung cho Media Viewer
 * Tuân thủ Quy tắc 1 (CSS Scope Isolation), 7 (Pure SVG), 14 (100% English UI), 15 (Cursor default) và 16 (Component Decomposition)
 * @param {{ onClick: (e: any) => void, className?: string, title?: string }} props
 */
function MediaViewerDeleteButton({ onClick, className = '', title = 'Delete (Backspace)' }) {
  return (
    <button
      type="button"
      className={`media-viewer-delete-btn ${className}`.trim()}
      onClick={onClick}
      title={title}
      aria-label={title}
    >
      <TrashIcon className="media-viewer-delete-btn__icon" />
    </button>
  );
}

export default MediaViewerDeleteButton;
