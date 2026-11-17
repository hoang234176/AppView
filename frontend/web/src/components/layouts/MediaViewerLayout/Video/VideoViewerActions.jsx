import MediaViewerRotateButton from '../MediaViewerRotateButton';
import MediaViewerDeleteButton from '../MediaViewerDeleteButton';
import MediaViewerInfoButton from '../MediaViewerInfoButton';
import MediaViewerCloseButton from '../MediaViewerCloseButton';
import useLayout from '../../../../hooks/useLayout';
import './VideoViewerActions.css';

/**
 * VideoViewerActions - Cụm nút thao tác cho Video Viewer
 * Tích hợp: Rotate, Delete, Get Info, Close
 * Khi ở chế độ Fullscreen, ẩn các nút Delete và Get Info, giữ lại nút Rotate và Close (đồng bộ với Lightbox ảnh)
 * Tuân thủ Quy tắc 1 (CSS Scope), 14 (100% English UI), 15 (Cursor default), 16 (Component Decomposition)
 * @param {{ item?: object, onClose?: () => void, isFullscreen?: boolean, onRotate?: (e: Event) => void }} props
 */
function VideoViewerActions({ item, onClose, isFullscreen = false, onRotate }) {
  const { openGetInfo, openDeleteFolder } = useLayout();

  const handleRotate = (e) => {
    e?.stopPropagation?.();
    onRotate?.(e);
  };

  const handleGetInfo = (e) => {
    e?.stopPropagation?.();
    openGetInfo?.(item);
  };

  const handleDelete = (e) => {
    e?.stopPropagation?.();
    openDeleteFolder?.(item);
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
