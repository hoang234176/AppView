import './PlayPauseIcon.css';

const PAUSE_PATH_LEFT = 'M 6 5 L 10 5 L 10 19 L 6 19 Z';
const PAUSE_PATH_RIGHT = 'M 14 5 L 18 5 L 18 19 L 14 19 Z';

const PLAY_PATH_LEFT = 'M 8 5 L 13.5 8.5 L 13.5 15.5 L 8 19 Z';
const PLAY_PATH_RIGHT = 'M 13.5 8.5 L 19 12 L 19 12 L 13.5 15.5 Z';

/**
 * PlayPauseIcon - Biểu tượng vector thuần (Pure SVG) hỗ trợ hiệu ứng chuyển cảnh morphing
 * giữa khối tam giác (Play) và 2 thanh đứng song song (Pause).
 *
 * @param {{
 *   isPlaying?: boolean,
 *   className?: string,
 *   width?: number,
 *   height?: number
 * }} props
 */
export function PlayPauseIcon({
  isPlaying = false,
  className = '',
  width = 20,
  height = 20,
  ...props
}) {
  const stateClass = isPlaying ? 'play-pause-icon--playing' : 'play-pause-icon--paused';
  const leftD = isPlaying ? PAUSE_PATH_LEFT : PLAY_PATH_LEFT;
  const rightD = isPlaying ? PAUSE_PATH_RIGHT : PLAY_PATH_RIGHT;

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 24 24"
      className={`play-pause-icon ${stateClass} ${className}`.trim()}
      aria-hidden="true"
      {...props}
    >
      {/* Mảnh bên trái: chuyển đổi giữa thanh chữ nhật đứng và nửa trái tam giác */}
      <path
        className="play-pause-icon__path play-pause-icon__path--left"
        d={leftD}
      />
      {/* Mảnh bên phải: chuyển đổi giữa thanh chữ nhật đứng và mũi nhọn tam giác */}
      <path
        className="play-pause-icon__path play-pause-icon__path--right"
        d={rightD}
      />
    </svg>
  );
}

export default PlayPauseIcon;
