import './CircularCopyProgressIcon.css';

/**
 * CircularCopyProgressIcon - Icon tiến trình sao chép kiểu kim đồng hồ (Clock Pie Progress) của macOS Finder
 * Tuân thủ Quy tắc 7 (Pure SVG), Quy tắc 2 (Dark/Light mode)
 * @param {number|null} [progress] - Tiến trình từ 0 đến 100 (tô nan quạt từ 12h theo chiều kim đồng hồ)
 * @param {string} [className] - Class bổ trợ
 */
export function CircularCopyProgressIcon({ progress = null, className = '', ...props }) {
  const isIndeterminate = progress === null || progress === undefined;
  const p = isIndeterminate ? 0 : Math.max(0, Math.min(100, Number(progress) || 0));

  const cx = 12;
  const cy = 12;
  const rOuter = 9.5;
  const rPie = 7.5;

  let piePath = '';
  if (!isIndeterminate && p > 0 && p < 100) {
    const angle = (p / 100) * 360;
    const rad = ((angle - 90) * Math.PI) / 180;
    const x = (cx + rPie * Math.cos(rad)).toFixed(2);
    const y = (cy + rPie * Math.sin(rad)).toFixed(2);
    const largeArc = angle > 180 ? 1 : 0;
    piePath = `M ${cx} ${cy} L ${cx} ${cy - rPie} A ${rPie} ${rPie} 0 ${largeArc} 1 ${x} ${y} Z`;
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={`circular-copy-icon ${isIndeterminate ? 'circular-copy-icon--indeterminate' : ''} ${className}`}
      aria-hidden="true"
      {...props}
    >
      {/* Vòng viền tròn ngoài */}
      <circle
        className="circular-copy-icon__track"
        cx={cx}
        cy={cy}
        r={rOuter}
        strokeWidth="1.5"
      />

      {/* Nan quạt tô kiểu kim đồng hồ */}
      {p >= 100 ? (
        <circle
          className="circular-copy-icon__pie"
          cx={cx}
          cy={cy}
          r={rPie}
        />
      ) : piePath ? (
        <path
          className="circular-copy-icon__pie"
          d={piePath}
        />
      ) : null}

      {/* Trạng thái chưa có phần trăm (Indeterminate): kim quét 360 độ */}
      {isIndeterminate && (
        <line
          className="circular-copy-icon__needle"
          x1={cx}
          y1={cy}
          x2={cx}
          y2={cy - rPie}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export default CircularCopyProgressIcon;
