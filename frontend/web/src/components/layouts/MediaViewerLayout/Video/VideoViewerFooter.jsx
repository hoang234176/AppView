import { useState, useCallback, useRef } from 'react';
import Rewind5Icon from '../../../../assets/icons/Rewind5Icon';
import PlayPauseIcon from '../../../../assets/icons/PlayPauseIcon';
import Forward5Icon from '../../../../assets/icons/Forward5Icon';
import FullscreenIcon from '../../../../assets/icons/FullscreenIcon';
import VideoViewerSettings from './VideoViewerSettings';
import VideoViewerVolume from './VideoViewerVolume';
import { formatVideoTime } from '../../../../utils/mediaUtils';
import './VideoViewerFooter.css';

/**
 * VideoViewerFooter - Thanh điều khiển phía dưới cho Video Viewer
 * Cấu trúc 2 tầng (2 div):
 * - Tầng trên (timeline-row): Thanh tiến trình thời gian [--:-- =========o================= --:--]
 *   Hỗ trợ click và kéo rê (Scrubbing / Dragging) tua mượt mà, thời gian ở đầu thanh nhảy trực tiếp theo con chạy
 * - Tầng dưới (controls-row):
 *   + Góc trái: Cụm 3 nút [Rewind 5s] - [Play] - [Forward 5s]
 *   + Góc phải: Nút [Fullscreen]
 * Tuân thủ Quy tắc 1 (CSS Scope & Padding/Margin = 0), 7 (Pure SVG), 14 (100% English UI), 15 (Cursor default), 16
 * @param {{
 *   isVisible?: boolean,
 *   onInteract?: () => void,
 *   duration?: number,
 *   currentTime?: number,
 *   isFullscreen?: boolean,
 *   onToggleFullscreen?: () => void,
 *   onSeek?: (time: number) => void,
 *   onRewind?: () => void,
 *   onForward?: () => void,
 *   isPlaying?: boolean,
 *   onTogglePlay?: () => void,
 *   playbackRate?: string,
 *   onSpeedChange?: (speed: string) => void,
 *   volume?: number,
 *   isMuted?: boolean,
 *   onVolumeChange?: (vol: number) => void,
 *   onToggleMute?: () => void
 * }} props
 */
function VideoViewerFooter({
  isVisible = true,
  onInteract,
  duration = null,
  currentTime = null,
  isFullscreen = false,
  onToggleFullscreen,
  onSeek,
  onRewind,
  onForward,
  isPlaying = true,
  onTogglePlay,
  playbackRate = '1',
  onSpeedChange,
  volume = 1,
  isMuted = false,
  onVolumeChange,
  onToggleMute,
}) {
  const [isRewindSpinning, setIsRewindSpinning] = useState(false);
  const [isForwardSpinning, setIsForwardSpinning] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [scrubTime, setScrubTime] = useState(0);

  const trackRef = useRef(null);
  const isDraggingRef = useRef(false);

  const validDuration = typeof duration === 'number' && Number.isFinite(duration) && duration > 0 ? duration : 0;
  const validCurrentTime = typeof currentTime === 'number' && Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0;

  const effectiveTime = isDragging ? scrubTime : validCurrentTime;
  const progressPercent = validDuration > 0
    ? Math.min(100, Math.max(0, (effectiveTime / validDuration) * 100))
    : 0;

  const displayCurrentTime = formatVideoTime(effectiveTime, duration);
  const displayTotalDuration = formatVideoTime(duration, duration);
  const fullscreenLabel = isFullscreen ? 'Exit Fullscreen (F)' : 'Full Screen (F)';

  const calculateTimeFromClientX = useCallback((clientX) => {
    if (!trackRef.current || !validDuration) return 0;
    const rect = trackRef.current.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return ratio * validDuration;
  }, [validDuration]);

  // Xử lý cả nhấp chuột (click) và kéo rê (drag) trên thanh tiến trình
  const handleTrackPointerDown = useCallback((e) => {
    e.stopPropagation();
    onInteract?.();
    if (!validDuration) return;

    const initialTime = calculateTimeFromClientX(e.clientX);
    setIsDragging(true);
    setScrubTime(initialTime);
    isDraggingRef.current = true;

    const handlePointerMove = (moveEvent) => {
      if (!isDraggingRef.current) return;
      onInteract?.();
      const nextTime = calculateTimeFromClientX(moveEvent.clientX);
      setScrubTime(nextTime);
    };

    const handlePointerUp = (upEvent) => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      setIsDragging(false);
      onInteract?.();

      const finalTime = calculateTimeFromClientX(upEvent.clientX);
      onSeek?.(finalTime);

      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
  }, [onInteract, validDuration, calculateTimeFromClientX, onSeek]);

  const handleRewindClick = useCallback((e) => {
    e.stopPropagation();
    onInteract?.();
    setIsRewindSpinning(false);
    requestAnimationFrame(() => {
      setIsRewindSpinning(true);
    });
    onRewind?.();
  }, [onInteract, onRewind]);

  const handleForwardClick = useCallback((e) => {
    e.stopPropagation();
    onInteract?.();
    setIsForwardSpinning(false);
    requestAnimationFrame(() => {
      setIsForwardSpinning(true);
    });
    onForward?.();
  }, [onInteract, onForward]);

  const handleRewindAnimEnd = useCallback(() => {
    setIsRewindSpinning(false);
  }, []);

  const handleForwardAnimEnd = useCallback(() => {
    setIsForwardSpinning(false);
  }, []);

  const handleContainerClick = useCallback((e) => {
    e.stopPropagation();
    onInteract?.();
  }, [onInteract]);

  const handlePlayPauseClick = useCallback((e) => {
    e.stopPropagation();
    onInteract?.();
    onTogglePlay?.();
  }, [onInteract, onTogglePlay]);

  const handleFullscreenClick = useCallback((e) => {
    e.stopPropagation();
    onInteract?.();
    onToggleFullscreen?.();
  }, [onInteract, onToggleFullscreen]);

  return (
    <div
      className={`video-viewer-footer ${isVisible ? '' : 'video-viewer-footer--hidden'}`.trim()}
      role="toolbar"
      aria-label="Video playback controls"
      aria-hidden={!isVisible}
      onPointerDown={onInteract}
      onMouseMove={onInteract}
    >
      {/* Tầng trên: Thanh tiến trình thời gian [--:-- =========o================= --:--] */}
      <div
        className="video-viewer-footer__timeline-row"
        role="group"
        aria-label="Video timeline"
        onClick={handleContainerClick}
      >
        <span
          className="video-viewer-footer__time video-viewer-footer__time--current"
          aria-label="Current time"
        >
          {displayCurrentTime}
        </span>

        <div
          ref={trackRef}
          className={`video-viewer-footer__track-container ${isDragging ? 'video-viewer-footer__track-container--dragging' : ''}`.trim()}
          role="progressbar"
          aria-valuenow={Math.round(progressPercent)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Video progress bar"
          tabIndex={-1}
          onPointerDown={handleTrackPointerDown}
        >
          <div className="video-viewer-footer__track">
            {/* Thanh tiến trình đã chạy (Played portion) */}
            <div
              className="video-viewer-footer__track-fill"
              style={{ width: `${progressPercent}%` }}
            >
              {/* Con chạy trượt (Scrubber Thumb) */}
              <div className="video-viewer-footer__thumb" />
            </div>
          </div>
        </div>

        <span
          className="video-viewer-footer__time video-viewer-footer__time--total"
          aria-label="Total duration"
        >
          {displayTotalDuration}
        </span>
      </div>

      {/* Tầng dưới: Hàng nút tương tác với video */}
      <div className="video-viewer-footer__controls-row">
        {/* Góc trái: Lùi 5s, Phát, Tiến 5s */}
        <div className="video-viewer-footer__left">
          <button
            type="button"
            className="video-viewer-footer__btn"
            onClick={handleRewindClick}
            title="Rewind 5 seconds"
            aria-label="Rewind 5 seconds"
          >
            <Rewind5Icon
              className="video-viewer-footer__btn-icon"
              isSpinning={isRewindSpinning}
              onAnimationEnd={handleRewindAnimEnd}
            />
          </button>

          <button
            type="button"
            className="video-viewer-footer__btn"
            onClick={handlePlayPauseClick}
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            aria-label={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          >
            <PlayPauseIcon
              isPlaying={isPlaying}
              className="video-viewer-footer__btn-icon"
              width={20}
              height={20}
            />
          </button>

          <button
            type="button"
            className="video-viewer-footer__btn"
            onClick={handleForwardClick}
            title="Forward 5 seconds"
            aria-label="Forward 5 seconds"
          >
            <Forward5Icon
              className="video-viewer-footer__btn-icon"
              isSpinning={isForwardSpinning}
              onAnimationEnd={handleForwardAnimEnd}
            />
          </button>

          <VideoViewerVolume
            volume={volume}
            isMuted={isMuted}
            onVolumeChange={onVolumeChange}
            onToggleMute={onToggleMute}
            onInteract={onInteract}
          />
        </div>

        {/* Góc phải: Nút Settings & Fullscreen */}
        <div className="video-viewer-footer__right">
          <VideoViewerSettings
            onInteract={onInteract}
            playbackRate={playbackRate}
            onSpeedChange={onSpeedChange}
          />
          <button
            type="button"
            className="video-viewer-footer__btn"
            onClick={handleFullscreenClick}
            title={fullscreenLabel}
            aria-label={fullscreenLabel}
          >
            <FullscreenIcon isFullscreen={isFullscreen} className="video-viewer-footer__btn-icon" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default VideoViewerFooter;
