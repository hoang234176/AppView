import MediaIcon from '../../../../assets/icons/MediaIcon';
import FileArchiveIcon from '../../../../assets/icons/FileArchiveIcon';
import './Step1TypeSelection.css';

/**
 * Bước 1: Chọn loại tải về (Media hoặc Archive)
 * Hiển thị 2 lựa chọn lớn ở trung tâm hộp thoại
 * Tuân thủ Quy tắc 14 (100% English), 15 (Desktop cursor: default), 16 (Component Decomposition)
 */
export function Step1TypeSelection({ onSelectType }) {
  return (
    <div className="step1-type-container">
      <div className="step1-type-heading">
        <h2 className="step1-type-title">Choose Download Type</h2>
        <p className="step1-type-description">
          Select what kind of content you want to download to continue.
        </p>
      </div>

      <div className="step1-type-grid">
        {/* Lựa chọn 1: Media (Video / Photo / Social) */}
        <button
          type="button"
          className="step1-type-card step1-type-card--media"
          onClick={() => onSelectType('media')}
        >
          <div className="step1-type-card__icon-box">
            <MediaIcon className="step1-type-card__icon" />
          </div>
          <div className="step1-type-card__content">
            <h3 className="step1-type-card__title">Media</h3>
            <p className="step1-type-card__desc">
              Download videos and photos from YouTube, TikTok, Facebook, Instagram, and more.
            </p>
          </div>
        </button>

        {/* Lựa chọn 2: Archive (Compressed files / direct links) */}
        <button
          type="button"
          className="step1-type-card step1-type-card--archive"
          onClick={() => onSelectType('archive')}
        >
          <div className="step1-type-card__icon-box">
            <FileArchiveIcon className="step1-type-card__icon" />
          </div>
          <div className="step1-type-card__content">
            <h3 className="step1-type-card__title">Archive</h3>
            <p className="step1-type-card__desc">
              Download photo and video archives from file hosting services and direct links (.zip, .rar, etc.).
            </p>
          </div>
        </button>
      </div>
    </div>
  );
}

export default Step1TypeSelection;
