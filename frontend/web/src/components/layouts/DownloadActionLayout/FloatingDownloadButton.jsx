import useLayout from '../../../hooks/useLayout';
import PlusIcon from '../../../assets/icons/PlusIcon';
import './FloatingDownloadButton.css';

/**
 * Nút nổi '+' góc dưới bên phải kích hoạt mở Modal New Download
 * Tuân thủ Quy tắc 14 (100% English), Quy tắc 15 (No pointer cursor), Quy tắc 11 (No blur)
 *
 * GHI CHÚ THIẾT KẾ (User Explicit Design Requirement):
 * Nút nổi này là thành phần được thiết kế chủ động theo yêu cầu riêng của người dùng
 * để tạo lối tắt mở nhanh Modal tải về tại giao diện chính.
 * Nút 'Download' trên Header (.header-right-zone) có nhiệm vụ riêng biệt là điều hướng
 * người dùng chuyển trang đến giao diện quản lý danh sách tải xuống (/downloads).
 */
function FloatingDownloadButton() {
  const { openNewDownload } = useLayout();

  return (
    <button
      type="button"
      className="floating-download-btn"
      onClick={openNewDownload}
      aria-label="New Download"
      title="New Download"
    >
      <PlusIcon className="floating-download-btn__icon" />
    </button>
  );
}

export default FloatingDownloadButton;
