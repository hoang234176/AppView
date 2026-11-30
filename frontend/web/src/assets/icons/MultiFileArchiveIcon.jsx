/**
 * MultiFileArchiveIcon - Icon bộ file nén / nhiều file nén xếp lớp (Stacked Multi-Archive)
 * Chuẩn Vector SVG 100% tự vẽ tay, phong cách macOS Stacks 3 lớp mờ dần
 * Tuân thủ Quy tắc 7 (Icon Management & Pure SVG), Quy tắc 14 (100% English) trong AGENTS.md
 */
export function MultiFileArchiveIcon({ className = '', ...props }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      {/* Lớp 3: File nén sau cùng (mờ nhiều nhất - opacity 0.35) */}
      <g opacity="0.35">
        <path d="M10 2h7l4 4v9" />
        <path d="M17 2v4h4" />
      </g>

      {/* Lớp 2: File nén ở giữa (mờ vừa - opacity 0.65) */}
      <g opacity="0.65">
        <path d="M7 5h7l4 4v9" />
        <path d="M14 5v4h4" />
      </g>

      {/* Lớp 1: File nén mặt trước (rõ nét 100% - full opacity) */}
      <g>
        {/* Đường viền thân file với góc bo đáy và nếp gấp đặc trưng */}
        <path d="M4 8h7l4 4v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8z" />
        <path d="M11 8v4h4" />

        {/* Khóa kéo răng zip (Zipper teeth) */}
        <path d="M8 11v-1" />
        <path d="M8 14v-1" />
        <path d="M8 17v-1" />

        {/* Khóa kéo / con trượt zip */}
        <circle cx="8" cy="19.5" r="1.2" />
      </g>
    </svg>
  );
}

export default MultiFileArchiveIcon;
