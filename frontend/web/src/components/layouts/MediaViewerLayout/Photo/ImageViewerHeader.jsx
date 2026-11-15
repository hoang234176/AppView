import ImageViewerActions from './ImageViewerActions';
import './ImageViewerHeader.css';

/**
 * ImageViewerHeader - Thanh thông tin trên ảnh và cụm nút thao tác ở góc trên bên phải
 * Tuân thủ Quy tắc 1 (CSS Isolation), 14 (100% English UI), 15 (Cursor default), 16 (Component Decomposition)
 * @param {{ item: object, onClose: () => void }} props
 */
function ImageViewerHeader({ item, onClose }) {
  const displayName = item?.name || 'Image';

  return (
    <div className="image-viewer-header" role="toolbar" aria-label="Image viewer controls">
      <div className="image-viewer-header__left">
        <span className="image-viewer-header__title" title={displayName}>
          {displayName}
        </span>
      </div>

      <ImageViewerActions onClose={onClose} />
    </div>
  );
}

export default ImageViewerHeader;
