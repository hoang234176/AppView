import SaveDestinationSummary from './SaveDestinationSummary';
import './Step3MediaDetails.css';

/**
 * Bước 3: Giao diện chi tiết xác nhận Media
 * Hiển thị tiêu đề h1 tên model và đẩy thư mục lưu xuống đáy
 * Tuân thủ Quy tắc 14 & 16
 */
export function Step3MediaDetails({
  url,
  selectedDrive,
  selectedPath,
}) {
  return (
    <div className="step3-media-container">
      <div className="step3-media-box">
        <h1 className="step3-media-title">Media Download</h1>
        <p className="step3-media-subtitle">
          {url ? `Source: ${url}` : 'Ready to download'}
        </p>
      </div>
      <SaveDestinationSummary
        selectedDrive={selectedDrive}
        selectedPath={selectedPath}
      />
    </div>
  );
}

export default Step3MediaDetails;
