import MediaViewerRotateButton from '../MediaViewerRotateButton';
import MediaViewerDeleteButton from '../MediaViewerDeleteButton';
import MediaViewerInfoButton from '../MediaViewerInfoButton';
import MediaViewerCloseButton from '../MediaViewerCloseButton';
import useLayout from '../../../../hooks/useLayout';
import './ImageViewerActions.css';

/**
 * ImageViewerActions - File cụm nút thao tác cho Image Viewer
 * Nằm ở góc trên bên phải, tích hợp: Rotate, Delete, Get Info, Close
 * Tuân thủ Quy tắc 1 (CSS Scope Isolation), 15 (Cursor default) và 16 (Component Decomposition)
 * @param {{ item?: object, onClose: () => void, onRotate?: (e: Event) => void, isFullscreen?: boolean }} props
 */
function ImageViewerActions({ item, onClose, onRotate, isFullscreen = false }) {
  const { openGetInfo, openDeleteFolder } = useLayout();

  const handleRotate = (e) => {
    e?.stopPropagation?.();
    onRotate?.(e);
  };

  const handleDelete = (e) => {
    e?.stopPropagation?.();
    openDeleteFolder?.(item);
  };

  const handleGetInfo = (e) => {
    e?.stopPropagation?.();
    openGetInfo?.(item);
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
