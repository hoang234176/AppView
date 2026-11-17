import { useState, useRef, useCallback, memo } from 'react';
import VolumeIcon from '../../../../assets/icons/VolumeIcon';
import './VideoViewerVolume.css';

/**
 * VideoViewerVolume - Cụm điều khiển âm lượng dạng viên thuốc mở rộng khi hover
 * - Bình thường: Nút tròn chứa icon loa
 * - Khi hover/kéo: Mở rộng thành viên thuốc hiển thị thanh trượt âm lượng
 * - Click vào icon loa: Toggle Mute / Unmute
 * - Phân ngưỡng icon: 0% / Mute (loa + x), <= 33% (1 sóng), 34-66% (2 sóng), 67-100% (3 sóng)
 *
 * Tuân thủ Quy tắc 1 (CSS Scope & Padding/Margin = 0), 7, 8, 14 (100% English UI), 15 (Cursor default), 16
 *
 * @param {{
 *   volume?: number,
 *   isMuted?: boolean,
 *   onVolumeChange?: (vol: number) => void,
 *   onToggleMute?: () => void,
 *   onInteract?: () => void
 * }} props
 */
export const VideoViewerVolume = memo(function VideoViewerVolume({
  volume = 1,
  isMuted = false,
  onVolumeChange,
  onToggleMute,
  onInteract,
}) {
  const [isDragging, setIsDragging] = useState(false);
  const trackRef = useRef(null);
  const isDraggingRef = useRef(false);

  const effectiveVolume = isMuted ? 0 : Math.max(0, Math.min(1, Number(volume) || 0));
  const percent = Math.round(effectiveVolume * 100);

  const calculateVolumeFromClientX = useCallback((clientX) => {
    try {
      if (!trackRef.current) return 0;
      const rect = trackRef.current.getBoundingClientRect();
      if (rect.width <= 0) return 0;
      const ratio = (clientX - rect.left) / rect.width;
      return Math.max(0, Math.min(1, Number(ratio.toFixed(2))));
    } catch (err) {
      console.error('[VideoViewerVolume] Error calculating volume:', err);
      return 0;
    } finally {
      // Hoàn tất tính toán volume
    }
  }, []);

  const handlePointerDown = useCallback((e) => {
    try {
      e.stopPropagation();
      onInteract?.();

      const newVol = calculateVolumeFromClientX(e.clientX);
      onVolumeChange?.(newVol);

      setIsDragging(true);
      isDraggingRef.current = true;

      const handlePointerMove = (moveEvent) => {
        if (!isDraggingRef.current) return;
        onInteract?.();
        const nextVol = calculateVolumeFromClientX(moveEvent.clientX);
        onVolumeChange?.(nextVol);
      };

      const handlePointerUp = () => {
        isDraggingRef.current = false;
        setIsDragging(false);
        onInteract?.();
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerUp);
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
    } catch (err) {
      console.error('[VideoViewerVolume] Error in handlePointerDown:', err);
    } finally {
      // Hoàn tất handlePointerDown
    }
  }, [calculateVolumeFromClientX, onInteract, onVolumeChange]);

  const handleToggleMuteClick = useCallback((e) => {
    try {
      e.stopPropagation();
      onInteract?.();
      onToggleMute?.();
    } catch (err) {
      console.error('[VideoViewerVolume] Error in handleToggleMuteClick:', err);
    } finally {
      // Hoàn tất handleToggleMuteClick
    }
  }, [onInteract, onToggleMute]);

  const labelText = isMuted || effectiveVolume === 0 ? 'Unmute (M)' : 'Mute (M)';

  return (
    <div
      className={`video-viewer-volume ${isDragging ? 'video-viewer-volume--expanded video-viewer-volume--dragging' : ''}`.trim()}
      onPointerDown={onInteract}
      role="group"
      aria-label="Volume controls"
    >
      {/* Nút bấm loa: click để Mute / Unmute */}
      <button
        type="button"
        className="video-viewer-volume__btn"
        onClick={handleToggleMuteClick}
        title={labelText}
        aria-label={labelText}
      >
        <VolumeIcon
          volume={effectiveVolume}
          isMuted={isMuted}
          className="video-viewer-volume__icon"
          width={20}
          height={20}
        />
      </button>

      {/* Rãnh trượt âm lượng nằm ngang: chỉ hiển thị khi hover hoặc kéo rê */}
      <div
        className="video-viewer-volume__slider"
        onPointerDown={handlePointerDown}
        role="slider"
        aria-label="Volume slider"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        tabIndex={-1}
      >
        <div className="video-viewer-volume__track" ref={trackRef}>
          <div
            className="video-viewer-volume__fill"
            style={{ width: `${percent}%` }}
          >
            <div className="video-viewer-volume__thumb" />
          </div>
        </div>
      </div>
    </div>
  );
});

export default VideoViewerVolume;
