import { memo, useMemo } from 'react';
import { MediaInfoModal } from '../components/layout/ViewerLayout';
import ImageViewerLayout from '../components/layouts/MediaViewerLayout/Photo/ImageViewerLayout';
import VideoViewerLayout from '../components/layouts/MediaViewerLayout/Video/VideoViewerLayout';
import { useViewerContext } from '../contexts/ViewerContext';
import { getPictureUrl, getVideoStreamUrl } from '../utils/formatters';

function buildMediaPlaylistItem(items, index, getUrl) {
  if (!items || items.length === 0 || typeof index !== 'number' || index < 0) return null;
  const safeIndex = Math.max(0, Math.min(index, items.length - 1));
  const playlist = items.map((entry) => ({
    ...entry,
    url: getUrl(entry),
  }));
  const current = playlist[safeIndex];
  if (!current) return null;
  return {
    ...current,
    currentIndex: safeIndex + 1,
    totalCount: playlist.length,
    playlist,
  };
}

/**
 * ViewerLayout — Area 9: Media Viewers & Player Modals
 * Encapsulates full-screen picture viewer, video viewer, and media info inspector.
 */
export const ViewerLayout = memo(({
  // Lightbox
  lightbox: propLightbox,
  onCloseLightbox: propOnCloseLightbox,

  // Video Player
  videoModalIndex: propVideoModalIndex,
  videos: propVideos,
  onCloseVideoModal: propOnCloseVideoModal,

  // Media Info
  infoModalData: propInfoModalData,
  onCloseInfoModal: propOnCloseInfoModal,
} = {}) => {
  const context = useViewerContext();

  const lightbox = propLightbox !== undefined ? propLightbox : context.lightbox;
  const onCloseLightbox = propOnCloseLightbox || context.onCloseLightbox;

  const videoModalIndex = propVideoModalIndex !== undefined ? propVideoModalIndex : context.videoModalIndex;
  const videos = propVideos || context.videos;
  const onCloseVideoModal = propOnCloseVideoModal || context.onCloseVideoModal;

  const infoModalData = propInfoModalData !== undefined ? propInfoModalData : context.infoModalData;
  const onCloseInfoModal = propOnCloseInfoModal || context.onCloseInfoModal;

  const activePhotoItem = useMemo(
    () => buildMediaPlaylistItem(lightbox?.pictures, lightbox?.index, getPictureUrl),
    [lightbox]
  );

  const activeVideoItem = useMemo(
    () => buildMediaPlaylistItem(videos, videoModalIndex, getVideoStreamUrl),
    [videos, videoModalIndex]
  );

  const videoViewerKey = activeVideoItem?.itemKey || activeVideoItem?.path || activeVideoItem?.name || 'video-viewer';

  return (
    <>
      {/* Photo Viewer (ported from main) */}
      {activePhotoItem && (
        <ImageViewerLayout
          key="photo-viewer"
          item={activePhotoItem}
          onClose={onCloseLightbox}
          onShowInfo={context.onShowMediaInfo}
          onDeleteItem={context.onDeleteMediaItem}
        />
      )}

      {/* Video Viewer (ported from main) */}
      {activeVideoItem && (
        <VideoViewerLayout
          key={videoViewerKey}
          item={activeVideoItem}
          onClose={onCloseVideoModal}
          onShowInfo={context.onShowMediaInfo}
          onDeleteItem={context.onDeleteMediaItem}
        />
      )}

      {/* Media Info Dialog Modal */}
      <MediaInfoModal
        isOpen={infoModalData?.isOpen}
        onClose={onCloseInfoModal}
        item={infoModalData?.item}
        type={infoModalData?.type}
      />
    </>
  );
});

ViewerLayout.displayName = 'ViewerLayout';
