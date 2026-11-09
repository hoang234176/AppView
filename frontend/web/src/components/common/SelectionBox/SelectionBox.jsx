import { forwardRef } from 'react';
import { createPortal } from 'react-dom';
import './SelectionBox.css';

/**
 * Component hiển thị khung hình chữ nhật kéo chọn nhiều mục (Marquee / Selection Box)
 * Render qua createPortal vào document.body để thoát khỏi transform của container và đảm bảo bám sát vị trí con chuột.
 * Sử dụng forwardRef để cho phép cập nhật style trực tiếp qua DOM, loại bỏ hoàn toàn re-render liên tục.
 * Tuân thủ Quy tắc 10 (Pure presentational component), không chứa logic hay padding/margin.
 */
const SelectionBox = forwardRef(function SelectionBox(_props, ref) {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={ref}
      className="contents-selection-box"
      style={{ display: 'none' }}
      aria-hidden="true"
    />,
    document.body
  );
});

export default SelectionBox;
