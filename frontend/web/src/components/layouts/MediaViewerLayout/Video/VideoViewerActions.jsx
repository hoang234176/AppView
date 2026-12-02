import MediaViewerRotateButton from '../MediaViewerRotateButton';
import MediaViewerDeleteButton from '../MediaViewerDeleteButton';
import MediaViewerInfoButton from '../MediaViewerInfoButton';
import MediaViewerCloseButton from '../MediaViewerCloseButton';
import './VideoViewerActions.css';

/**
 * VideoViewerActions - Cụm nút thao tác cho Video Viewer
 * Tích hợp: Rotate, Delete, Get Info, Close
 */
function VideoViewerActions({ item, onClose, isFullscreen = false, onRotate, onShowInfo, onDeleteItem }) {
  const handleRotate = (e) => {
    e?.stopPropagation?.();
    onRotate?.(e);
  };

  const handleGetInfo = (e) => {
    e?.stopPropagation?.();
    onShowInfo?.(item, 'video');
  };

  const handleDelete = (e) => {
    e?.stopPropagation?.();
    onDeleteItem?.(item);
  };

  return (
    <div className="video-viewer-actions" role="toolbar" aria-label="Video actions">
      <MediaViewerRotateButton onClick={handleRotate} />
      {!isFullscreen && <MediaViewerDeleteButton onClick={handleDelete} />}
      {!isFullscreen && <MediaViewerInfoButton onClick={handleGetInfo} />}
      <MediaViewerCloseButton onClick={onClose} />
    </div>
  );
}

export default VideoViewerActions;
