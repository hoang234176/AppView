import useMediaViewer from '../../../hooks/useMediaViewer';
import ImageViewerLayout from './Photo/ImageViewerLayout';
import VideoViewerLayout from './Video/VideoViewerLayout';

/**
 * MediaViewerLayout - Tầng hiển thị Media toàn màn hình (z-index: 2000)
 * Điều phối hiển thị giữa ImageViewerLayout (Xanh lá) và VideoViewerLayout (Xanh dương)
 * Tuân thủ Quy tắc 16
 */
function MediaViewerLayout() {
  const { isOpen, activeMedia, closeMedia } = useMediaViewer();

  if (!isOpen || !activeMedia) {
    return null;
  }

  const mediaType = activeMedia.resolvedType || activeMedia.type;

  const mediaKey = activeMedia.itemKey || activeMedia.path || activeMedia.name;

  if (mediaType === 'picture') {
    return <ImageViewerLayout key="photo-viewer" item={activeMedia} onClose={closeMedia} />;
  }

  if (mediaType === 'video') {
    return <VideoViewerLayout key={mediaKey} item={activeMedia} onClose={closeMedia} />;
  }

  return null;
}

export default MediaViewerLayout;
