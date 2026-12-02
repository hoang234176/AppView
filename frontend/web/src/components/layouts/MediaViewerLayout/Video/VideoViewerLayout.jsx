import Loading from '../../../common/Loading/Loading';
import ArrowUpIcon from '../../../../assets/icons/ArrowUpIcon';
import ArrowDownIcon from '../../../../assets/icons/ArrowDownIcon';
import VideoViewerHeader from './VideoViewerHeader';
import VideoViewerFooter from './VideoViewerFooter';
import VideoViewerIndicator from './VideoViewerIndicator';
import useVideoViewer from '../../../../hooks/useVideoViewer';
import './VideoViewerLayout.css';

/**
 * VideoViewerLayout - Khung hiển thị video toàn màn hình (z-index: 2000)
 * Thành phần hiển thị thuần túy (Presentation Component). Toàn bộ logic, state và lifecycle
 * được trừu tượng hóa và quản lý tập trung thông qua Custom Hook useVideoViewer.
 *
 * Tuân thủ nghiêm ngặt:
 * - Quy tắc 1: CSS Scope Isolation & Padding/Margin = 0
 * - Quy tắc 10: Tách biệt hoàn toàn Logic vào src/hooks/
 * - Quy tắc 14: 100% English UI
 * - Quy tắc 15: Con trỏ chuột mặc định (cursor: default)
 * - Quy tắc 16: Phân rã hàm nhỏ chuyên biệt, không ôm đồm logic
 * - Quy tắc 17: Kiến trúc 4 tầng phân lập rõ ràng
 * - Quy tắc 18: Chuẩn hóa đường dẫn tài nguyên an toàn
 *
 * @param {{ item?: object, onClose?: () => void }} props
 */
function VideoViewerLayout({ item, onClose, onShowInfo, onDeleteItem }) {
  const {
    containerRef,
    videoRef,
    currentItem,
    playlist,
    slideAnimation,
    setSlideAnimation,
    isLoading,
    areControlsVisible,
    duration,
    currentTime,
    isFullscreen,
    isPlaying,
    playbackRate,
    volume,
    isMuted,
    rotationDeg,
    fitScale,
    zoomScale,
    isZoomed,
    panOffset,
    isDragging,
    indicator,
    videoSrc,
    currentMediaKey,
    hasPrevious,
    hasNext,
    resetHideTimer,
    handleFullscreenToggle,
    handleToggleControls,
    handleCenterClick,
    handleNavPrevious,
    handleNavNext,
    handleRotate,
    handleSeek,
    handleSpeedChange,
    handleVolumeChange,
    handleToggleMute,
    handleRewind5FromUI,
    handleForward5FromUI,
    handleTogglePlayFromUI,
    handleVideoLoadedMetadata,
    handleTimeUpdate,
    handleVideoLoadedData,
    handleVideoWaiting,
    handleVideoPlaying,
    handleVideoPlay,
    handleVideoPause,
    handleVideoError,
  } = useVideoViewer({ item, onClose, onShowInfo, onDeleteItem });

  return (
    <div
      ref={containerRef}
      className="video-viewer-layout"
      role="dialog"
      aria-modal="true"
      aria-label={`Video Viewer - ${currentItem?.name || 'Untitled'}`}
    >
      <VideoViewerHeader
        item={currentItem}
        onClose={onClose}
        isVisible={areControlsVisible}
        onInteract={resetHideTimer}
        isFullscreen={isFullscreen}
        onRotate={handleRotate}
        onShowInfo={onShowInfo}
        onDeleteItem={onDeleteItem}
      />

      {/* Lớp tương tác toggle ẩn/hiện Header & Footer và điều phối Zoom / Pan */}
      <div
        className="video-viewer-layout__interaction-layer"
        onClick={(e) => handleCenterClick(e, handleToggleControls)}
        role="button"
        tabIndex={-1}
        aria-label={isZoomed ? 'Zoomed video canvas' : 'Toggle controls'}
      />

      {/* Cụm 2 nút mũi tên điều hướng dọc ở bên phải (đồng bộ theo Header & Footer) */}
      {playlist.length > 1 && !isZoomed && (
        <div
          className={`video-viewer-layout__nav-vertical ${!areControlsVisible ? 'video-viewer-layout__nav-vertical--hidden' : ''}`.trim()}
          onPointerDown={resetHideTimer}
        >
          <button
            type="button"
            className="video-viewer-layout__nav-btn"
            onClick={handleNavPrevious}
            disabled={!hasPrevious}
            aria-label="Previous video (ArrowUp)"
          >
            <ArrowUpIcon className="video-viewer-layout__nav-icon" />
          </button>
          <button
            type="button"
            className="video-viewer-layout__nav-btn"
            onClick={handleNavNext}
            disabled={!hasNext}
            aria-label="Next video (ArrowDown)"
          >
            <ArrowDownIcon className="video-viewer-layout__nav-icon" />
          </button>
        </div>
      )}

      {/* Sân khấu trình chiếu video và loading với hiệu ứng trượt animation */}
      <div
        key={currentMediaKey}
        className={`video-viewer-layout__stage ${slideAnimation ? `video-viewer-layout__stage--${slideAnimation}` : ''}`.trim()}
        onAnimationEnd={() => setSlideAnimation(null)}
      >
        {isLoading && (
          <Loading text="" size="lg" className="video-viewer-layout__loading" />
        )}

        {videoSrc && (
          <video
            ref={videoRef}
            className="video-viewer-player"
            src={videoSrc}
            autoPlay
            playsInline
            loop
            style={{
              transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomScale * fitScale}) rotate(${rotationDeg}deg)`,
              transition: isDragging ? 'none' : 'transform 0.24s cubic-bezier(0.25, 1, 0.5, 1)',
            }}
            onLoadedMetadata={handleVideoLoadedMetadata}
            onTimeUpdate={handleTimeUpdate}
            onLoadedData={handleVideoLoadedData}
            onCanPlay={handleVideoLoadedData}
            onWaiting={handleVideoWaiting}
            onPlaying={handleVideoPlaying}
            onPlay={handleVideoPlay}
            onPause={handleVideoPause}
            onError={handleVideoError}
          />
        )}
      </div>

      {/* Thẻ phản hồi HUD trung tâm (z-index: 6, hiển thị trong 500ms khi thao tác Play/Pause/±5s) */}
      <VideoViewerIndicator indicator={indicator} />

      <VideoViewerFooter
        isVisible={areControlsVisible}
        onInteract={resetHideTimer}
        duration={duration}
        currentTime={currentTime}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleFullscreenToggle}
        onSeek={handleSeek}
        onRewind={handleRewind5FromUI}
        onForward={handleForward5FromUI}
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlayFromUI}
        playbackRate={playbackRate}
        onSpeedChange={handleSpeedChange}
        volume={volume}
        isMuted={isMuted}
        onVolumeChange={handleVolumeChange}
        onToggleMute={handleToggleMute}
      />
    </div>
  );
}

export default VideoViewerLayout;
