import MediaViewerCloseButton from '../MediaViewerCloseButton';
import './ImageViewerActions.css';

/**
 * ImageViewerActions - File cụm nút thao tác cho Image Viewer
 * Nằm ở góc trên bên phải, tích hợp nút đóng và sẵn sàng gắn các nút chức năng sau này
 * Tuân thủ Quy tắc 1 (CSS Scope Isolation), 15 (Cursor default) và 16 (Component Decomposition)
 * @param {{ onClose: () => void }} props
 */
function ImageViewerActions({ onClose }) {
  return (
    <div className="image-viewer-actions" role="toolbar" aria-label="Image actions">
      {/* Khu vực chứa các nút chức năng thao tác sau này */}
      <MediaViewerCloseButton onClick={onClose} />
    </div>
  );
}

export default ImageViewerActions;
