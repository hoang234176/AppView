import Rewind5Icon from '../../../../assets/icons/Rewind5Icon';
import Forward5Icon from '../../../../assets/icons/Forward5Icon';
import PlayIcon from '../../../../assets/icons/PlayIcon';
import PauseIcon from '../../../../assets/icons/PauseIcon';
import './VideoViewerIndicator.css';

/**
 * Trả về nội dung và nhãn trợ năng phù hợp cho từng loại indicator
 * Tuân thủ Quy tắc 7 (Pure SVG), 14 (100% English accessibility labels) và 16 (Tách hàm con theo chức năng)
 * @param {'play' | 'pause' | 'rewind' | 'forward'} type
 */
function getIndicatorContent(type) {
  switch (type) {
    case 'play':
      return {
        label: 'Play',
        node: <PlayIcon className="video-viewer-indicator__icon" width={32} height={32} />,
      };
    case 'pause':
      return {
        label: 'Pause',
        node: <PauseIcon className="video-viewer-indicator__icon" width={32} height={32} />,
      };
    case 'rewind':
      return {
        label: 'Rewind 5 seconds',
        node: <Rewind5Icon className="video-viewer-indicator__icon-seek" isSpinning={true} />,
      };
    case 'forward':
      return {
        label: 'Forward 5 seconds',
        node: <Forward5Icon className="video-viewer-indicator__icon-seek" isSpinning={true} />,
      };
    default:
      return null;
  }
}

/**
 * VideoViewerIndicator - Thẻ phản hồi thị giác HUD trung tâm (z-index: 6)
 * Hiển thị chớp nhoáng trong 500ms khi người dùng thao tác Play, Pause, hoặc tua ±5s.
 * Thiết kế đồng bộ hình tròn 100% vector SVG (Quy tắc 7).
 * Tuân thủ Quy tắc 1 (CSS Scope & Padding/Margin), 11 (No-Blur), 14 (English accessibility), 15 (Cursor default), 16
 *
 * @param {{
 *   indicator?: { type: 'play' | 'pause' | 'rewind' | 'forward', id: number } | null
 * }} props
 */
export function VideoViewerIndicator({ indicator }) {
  if (!indicator?.type) return null;

  const content = getIndicatorContent(indicator.type);
  if (!content) return null;

  return (
    <div
      key={indicator.id}
      className={`video-viewer-indicator video-viewer-indicator--${indicator.type}`}
      role="status"
      aria-live="polite"
      aria-label={content.label}
    >
      {content.node}
    </div>
  );
}

export default VideoViewerIndicator;
