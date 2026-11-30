import './EmptyState.css';

/**
 * EmptyState - Component tái sử dụng hiển thị trạng thái rỗng hoặc không có kết quả tìm kiếm
 * Thiết kế chuẩn Apple Human Interface Guidelines / macOS SF Pro
 *
 * @param {object} props
 * @param {React.ComponentType<{ className?: string }>} [props.Icon] - Icon biểu tượng hiển thị trong icon-box
 * @param {string} [props.title] - Tiêu đề chính
 * @param {React.ReactNode} [props.description] - Đoạn văn bản mô tả phụ
 * @param {React.ReactNode} [props.action] - Nút hoặc hành động bổ sung nếu có
 * @param {string} [props.className] - CSS class tùy biến thêm
 */
function EmptyState({
  Icon,
  title,
  description,
  action,
  className = '',
}) {
  return (
    <div className={`empty-state ${className}`.trim()}>
      {Icon && (
        <div className="empty-state__icon-box" aria-hidden="true">
          <Icon className="empty-state__icon" />
        </div>
      )}
      {title && <h2 className="empty-state__title">{title}</h2>}
      {description && <p className="empty-state__desc">{description}</p>}
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  );
}

export default EmptyState;
