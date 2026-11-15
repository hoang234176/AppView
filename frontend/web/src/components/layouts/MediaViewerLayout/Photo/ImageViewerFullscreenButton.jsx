import FullscreenIcon from '../../../../assets/icons/FullscreenIcon';
import './ImageViewerFullscreenButton.css';

/**
 * ImageViewerFullscreenButton - Nút bật/tắt toàn màn hình ở góc dưới bên phải
 * Tuân thủ Quy tắc 1 (CSS Isolation), 7 (Pure SVG), 14 (100% English UI), 15 (Cursor default), 16 (Component Decomposition)
 * @param {{ isFullscreen: boolean, onClick: () => void, isVisible?: boolean, className?: string }} props
 */
function ImageViewerFullscreenButton({
  isFullscreen,
  onClick,
  isVisible = true,
  className = '',
}) {
  const label = isFullscreen ? 'Exit Fullscreen (F)' : 'Full Screen (F)';

  return (
    <button
      type="button"
      className={`image-viewer-fullscreen-btn ${isVisible ? '' : 'image-viewer-fullscreen-btn--hidden'} ${className}`.trim()}
      onClick={onClick}
      title={label}
      aria-label={label}
      tabIndex={isVisible ? 0 : -1}
    >
      <FullscreenIcon isFullscreen={isFullscreen} className="image-viewer-fullscreen-btn__icon" />
    </button>
  );
}

export default ImageViewerFullscreenButton;
