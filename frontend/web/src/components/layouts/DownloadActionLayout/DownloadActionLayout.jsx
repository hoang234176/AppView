import FloatingDownloadButton from './FloatingDownloadButton';
import FloatingDownloadWidget from './FloatingDownloadWidget';
import './DownloadActionLayout.css';

/**
 * DownloadActionLayout - Lớp quản lý các nút nổi hành động Download tại App.jsx
 * - FloatingDownloadWidget: Nút nổi hiển thị tiến trình % hình tròn và drawer danh sách file tải
 * - FloatingDownloadButton: Nút nổi '+' góc dưới bên phải kích hoạt mở Modal New Download
 */
function DownloadActionLayout() {
  return (
    <div className="download-action-layout contents">
      <FloatingDownloadWidget />
      <FloatingDownloadButton />
    </div>
  );
}

export default DownloadActionLayout;
