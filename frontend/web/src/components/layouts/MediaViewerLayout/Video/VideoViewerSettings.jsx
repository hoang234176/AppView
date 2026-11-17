import { useState, useRef, useEffect, useCallback, memo } from 'react';
import SettingsIcon from '../../../../assets/icons/SettingsIcon';
import ChevronRight from '../../../../assets/icons/ChevronRight';
import ChevronLeft from '../../../../assets/icons/ChevronLeft';
import CheckIcon from '../../../../assets/icons/CheckIcon';
import './VideoViewerSettings.css';

const SPEED_OPTIONS = [
  { label: '0.25x', value: '0.25' },
  { label: '0.5x', value: '0.5' },
  { label: '0.75x', value: '0.75' },
  { label: 'Normal', value: '1' },
  { label: '1.25x', value: '1.25' },
  { label: '1.5x', value: '1.5' },
  { label: '1.75x', value: '1.75' },
  { label: '2x', value: '2' },
];

/**
 * VideoViewerSettings - Menu cài đặt tốc độ phát video (Playback Speed)
 * Thiết kế chuẩn Apple Media Player / YouTube:
 * - Trượt ngang chuyển panel từ phải sang trái (Slide animation thuần GPU)
 * - Chiều cao tĩnh phân theo class CSS, triệt tiêu 100% Forced Reflow và Layout Thrashing
 * - Giới hạn 4-5 dòng trong khung nhìn, cuộn mượt cho danh sách dài
 * - Tuân thủ Quy tắc 1, 7, 11 (No-Blur), 14 (100% English UI), 15 (Cursor default), 16 (Decomposition)
 *
 * @param {{
 *   onInteract?: () => void,
 *   playbackRate?: string,
 *   onSpeedChange?: (speed: string) => void
 * }} props
 */
export const VideoViewerSettings = memo(function VideoViewerSettings({
  onInteract,
  playbackRate = '1',
  onSpeedChange,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeView, setActiveView] = useState('main'); // 'main' | 'speed'
  const [selectedSpeed, setSelectedSpeed] = useState(playbackRate);

  const containerRef = useRef(null);

  // Đồng bộ tốc độ khi prop thay đổi từ ngoài
  useEffect(() => {
    setSelectedSpeed(playbackRate);
  }, [playbackRate]);

  // Đóng menu khi nhấp chuột ra ngoài hoặc nhấn phím Escape
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
        setActiveView('main');
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setActiveView('main');
      }
    };

    document.addEventListener('pointerdown', handleClickOutside, true);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('pointerdown', handleClickOutside, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen]);

  const toggleOpen = useCallback((e) => {
    e.stopPropagation();
    onInteract?.();
    setIsOpen((prev) => {
      const next = !prev;
      setActiveView('main');
      return next;
    });
  }, [onInteract]);

  const handleOpenSpeed = useCallback((e) => {
    e.stopPropagation();
    onInteract?.();
    setActiveView('speed');
  }, [onInteract]);

  const handleBackToMain = useCallback((e) => {
    e.stopPropagation();
    onInteract?.();
    setActiveView('main');
  }, [onInteract]);

  const handleSelectSpeed = useCallback((val) => {
    onInteract?.();
    setSelectedSpeed(val);
    onSpeedChange?.(val);
  }, [onInteract, onSpeedChange]);

  const currentSpeedLabel = SPEED_OPTIONS.find((s) => s.value === selectedSpeed)?.label || 'Normal';
  const isSubView = activeView === 'speed';

  return (
    <div className="video-viewer-settings" ref={containerRef}>
      {/* Nút bấm mở Settings */}
      <button
        type="button"
        className={`video-viewer-footer__btn video-viewer-settings__btn ${
          isOpen ? 'video-viewer-settings__btn--active' : ''
        }`.trim()}
        onClick={toggleOpen}
        title="Settings"
        aria-label="Settings"
        aria-expanded={isOpen}
      >
        <SettingsIcon className="video-viewer-footer__btn-icon video-viewer-settings__icon" />
      </button>

      {/* Popover Panel */}
      {isOpen && (
        <div
          className={`video-viewer-settings__panel ${
            isSubView ? 'video-viewer-settings__panel--sub' : ''
          }`.trim()}
          role="dialog"
          aria-label="Video settings"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div
            className={`video-viewer-settings__slider ${
              isSubView ? 'video-viewer-settings__slider--sub' : ''
            }`.trim()}
          >
            {/* Panel 1: Menu chính (Tùy chọn Speed) */}
            <div className="video-viewer-settings__view">
              <button
                type="button"
                className="video-viewer-settings__row"
                onClick={handleOpenSpeed}
              >
                <span className="video-viewer-settings__row-label">Speed</span>
                <span className="video-viewer-settings__row-value">
                  <span className="video-viewer-settings__row-text">{currentSpeedLabel}</span>
                  <ChevronRight className="video-viewer-settings__chevron" />
                </span>
              </button>
            </div>

            {/* Panel 2: Menu con chọn tốc độ (Trượt từ bên phải qua) */}
            <div className="video-viewer-settings__view video-viewer-settings__view--sub">
              <div className="video-viewer-settings__sub-header">
                <button
                  type="button"
                  className="video-viewer-settings__back-btn"
                  onClick={handleBackToMain}
                  title="Back"
                  aria-label="Back"
                >
                  <ChevronLeft className="video-viewer-settings__back-icon" />
                  <span className="video-viewer-settings__sub-title">Playback speed</span>
                </button>
              </div>

              {/* Danh sách cuộn tự fit 4-5 dòng trong khung nhìn */}
              <div className="video-viewer-settings__list" role="menu">
                {SPEED_OPTIONS.map((opt) => {
                  const isSelected = opt.value === selectedSpeed;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={`video-viewer-settings__row ${
                        isSelected ? 'video-viewer-settings__row--selected' : ''
                      }`.trim()}
                      onClick={() => handleSelectSpeed(opt.value)}
                      role="menuitemradio"
                      aria-checked={isSelected}
                    >
                      <span className="video-viewer-settings__row-left">
                        <span className="video-viewer-settings__check-slot" aria-hidden="true">
                          {isSelected && <CheckIcon className="video-viewer-settings__check-icon" />}
                        </span>
                        <span className="video-viewer-settings__row-label">{opt.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

export default VideoViewerSettings;
