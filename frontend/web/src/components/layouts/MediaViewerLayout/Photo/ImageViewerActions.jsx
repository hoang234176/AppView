import MediaViewerRotateButton from '../MediaViewerRotateButton';
import MediaViewerDeleteButton from '../MediaViewerDeleteButton';
import MediaViewerInfoButton from '../MediaViewerInfoButton';
import MediaViewerCloseButton from '../MediaViewerCloseButton';
import './ImageViewerActions.css';

/**
 * ImageViewerActions - File cụm nút thao tác cho Image Viewer
 * Nằm ở góc trên bên phải, tích hợp: Rotate, Delete, Get Info, Close
 */
function ImageViewerActions({ item, onClose, onRotate, onShowInfo, onDeleteItem, isFullscreen = false }) {
  const handleRotate = (e) => {
    e?.stopPropagation?.();
    onRotate?.(e);
  };

  const handleDelete = (e) => {
    e?.stopPropagation?.();
    onDeleteItem?.(item);
  };

  const handleGetInfo = (e) => {
    e?.stopPropagation?.();
    onShowInfo?.(item, 'picture');
  };

  return (
    <div className="image-viewer-actions" role="toolbar" aria-label="Image actions">
      <MediaViewerRotateButton onClick={handleRotate} />
      {!isFullscreen && <MediaViewerDeleteButton onClick={handleDelete} />}
      {!isFullscreen && <MediaViewerInfoButton onClick={handleGetInfo} />}
      <MediaViewerCloseButton onClick={onClose} />
    </div>
  );
}

export default ImageViewerActions;
