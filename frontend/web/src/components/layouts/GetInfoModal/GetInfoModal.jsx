import { useState, useRef, useEffect } from 'react';
import useGetInfoModal from '../../../hooks/useGetInfoModal';
import InfoCircleIcon from '../../../assets/icons/InfoCircleIcon';
import FolderPreviewIcon from '../../../assets/icons/FolderPreviewIcon';
import PlayIcon from '../../../assets/icons/PlayIcon';
import ThumbnailIcon from '../../../assets/icons/ThumbnailIcon';
import FoldedDocIcon from '../../../assets/icons/FoldedDocIcon';
import Loading from '../../common/Loading/Loading';
import './GetInfoModal.css';

/**
 * Component hiển thị Modal xem thông tin chi tiết thư mục, ảnh hoặc video (Get Info)
 * Tuân thủ Quy tắc 10 (Pure presentational component), Quy tắc 11 (Zero blur/shadow) và Quy tắc 14 (100% English)
 */
function GetInfoModal() {
  const {
    isOpen,
    isLoading,
    infoData,
    showBytes,
    showDetailContains,
    toggleSizeFormat,
    toggleContainsFormat,
    handleClose,
    handleKeyDown,
  } = useGetInfoModal();

  const [thumbError, setThumbError] = useState(false);
  const [prevThumb, setPrevThumb] = useState(infoData.thumbnailUrl);
  const innerRef = useRef(null);
  const [bodyHeight, setBodyHeight] = useState(undefined);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (!isOpen) {
      setBodyHeight(undefined);
    }
  }

  useEffect(() => {
    if (!innerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        // 20px padding (10px top + 10px bottom) + 2px border (1px top + 1px bottom)
        const innerH = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
        if (innerH > 0) {
          setBodyHeight(Math.round(innerH) + 22);
        }
      }
    });
    observer.observe(innerRef.current);
    return () => observer.disconnect();
  }, [isOpen]);

  if (infoData.thumbnailUrl !== prevThumb) {
    setPrevThumb(infoData.thumbnailUrl);
    setThumbError(false);
  }

  if (!isOpen) return null;

  return (
    <div
      className="get-info-backdrop"
      onClick={handleClose}
      onKeyDown={handleKeyDown}
      tabIndex={-1}
      role="presentation"
    >
      <div
        className="get-info-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="get-info-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header với icon tròn căn trái chuẩn macOS Alert và preview sát lề phải */}
        <div className="get-info-dialog__header">
          <div className="get-info-dialog__header-left">
            <div className="get-info-dialog__icon-box">
              <InfoCircleIcon className="get-info-dialog__icon" />
            </div>
            <h2 id="get-info-dialog-title" className="get-info-dialog__title">
              Get Info
            </h2>
          </div>

          <div className="get-info-dialog__preview" aria-hidden="true">
            {isLoading ? (
              <div className="get-info-dialog__preview-loading">
                <Loading size="sm" text="" />
              </div>
            ) : infoData.isFolder ? (
              <div className="get-info-dialog__folder-mac-preview">
                <FolderPreviewIcon previews={infoData.previews || []} />
              </div>
            ) : infoData.thumbnailUrl && !thumbError ? (
              <div className="get-info-dialog__thumb-wrapper">
                <img
                  src={infoData.thumbnailUrl}
                  alt={infoData.name}
                  className="get-info-dialog__thumb-img"
                  onError={() => setThumbError(true)}
                />
              </div>
            ) : (
              <div className="get-info-dialog__media-fallback">
                {infoData.type === 'video' ? (
                  <PlayIcon className="get-info-dialog__folder-icon" />
                ) : (
                  <ThumbnailIcon className="get-info-dialog__folder-icon" />
                )}
              </div>
            )}
          </div>
        </div>

        {/* Khối hiển thị chi tiết thông số (Specs List) */}
        <div
          className="get-info-dialog__body"
          style={bodyHeight ? { height: `${bodyHeight}px` } : undefined}
        >
          <div ref={innerRef} className="get-info-dialog__body-inner">
            {isLoading ? (
              <div className="get-info-dialog__loading">
                <Loading size="sm" text="Calculating..." />
              </div>
            ) : (
              <div className="get-info-dialog__specs">
                <div className="get-info-dialog__row">
                  <span className="get-info-dialog__label">Name</span>
                  <span className="get-info-dialog__val">{infoData.name || '—'}</span>
                </div>
                <div className="get-info-dialog__row">
                  <span className="get-info-dialog__label">Kind</span>
                  <span className="get-info-dialog__val">{infoData.kind}</span>
                </div>
                <div
                  className="get-info-dialog__row get-info-dialog__row--clickable"
                  onClick={toggleSizeFormat}
                  title="Click to toggle between formatted size and bytes"
                >
                  <span className="get-info-dialog__label">Size</span>
                  <span className="get-info-dialog__val">
                    {showBytes ? infoData.sizeBytes : infoData.sizeFormatted}
                  </span>
                </div>
                {infoData.dimensions ? (
                  <div className="get-info-dialog__row">
                    <span className="get-info-dialog__label">Dimensions</span>
                    <span className="get-info-dialog__val">{infoData.dimensions}</span>
                  </div>
                ) : null}
                {infoData.duration ? (
                  <div className="get-info-dialog__row">
                    <span className="get-info-dialog__label">Duration</span>
                    <span className="get-info-dialog__val">{infoData.duration}</span>
                  </div>
                ) : null}
                {infoData.isFolder ? (
                  <div
                    className="get-info-dialog__row get-info-dialog__row--clickable"
                    onClick={toggleContainsFormat}
                    title="Click to toggle between total items and detailed breakdown"
                  >
                    <span className="get-info-dialog__label">Contains</span>
                    <span className="get-info-dialog__val">
                      {showDetailContains ? infoData.containsDetail : infoData.containsSummary}
                    </span>
                  </div>
                ) : null}
                <div className="get-info-dialog__row">
                  <span className="get-info-dialog__label">Modified</span>
                  <span className="get-info-dialog__val">{infoData.modifiedText}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Nút đóng dạng viên thuốc chuẩn macOS (Pill Button) */}
        <div className="get-info-dialog__footer">
          <button
            type="button"
            className="get-info-dialog__btn"
            onClick={handleClose}
            autoFocus
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export default GetInfoModal;
