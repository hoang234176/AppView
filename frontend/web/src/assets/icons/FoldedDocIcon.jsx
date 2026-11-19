/**
 * Biểu tượng tờ tài liệu gấp góc (macOS Dog-Ear Document Sheet)
 * Hỗ trợ các định dạng: 'image' (picture), 'video', 'archive' (zip)
 */
export function FoldedDocIcon({ type = 'picture', className = '', ...props }) {
  const normalizedType = (() => {
    switch (type) {
      case 'video':
      case 'movie':
        return 'video';
      case 'archive':
      case 'zip':
        return 'archive';
      case 'image':
      case 'picture':
      case 'photo':
      default:
        return 'image';
    }
  })();

  return (
    <div
      className={`media-card__folded-doc media-card__folded-doc--${normalizedType} ${className}`.trim()}
      {...props}
    >
      <svg
        viewBox="0 0 70 90"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="media-card__folded-svg"
        aria-hidden="true"
      >
        {/* Thân tờ tài liệu với góc vát trên bên phải */}
        <path
          d="M 6 0 H 52 L 70 18 V 84 A 6 6 0 0 1 64 90 H 6 A 6 6 0 0 1 0 84 V 6 A 6 6 0 0 1 6 0 Z"
          className="media-card__doc-body"
        />

        {/* Nếp gấp lật xuống ở góc trên bên phải (Dog-Ear Flap) */}
        <path
          d="M 52 0 V 14 A 4 4 0 0 0 56 18 H 70 Z"
          className="media-card__doc-flap"
        />

        {/* 1. Biểu tượng Video / Phim - Đồng bộ chuẩn MediaIcon Sidebar (chiếm 60% chiều ngang, nét thanh mảnh) */}
        {normalizedType === 'video' && (
          <svg
            x="14"
            y="36"
            width="42"
            height="33"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="media-card__doc-icon-stroke"
          >
            <rect x="2" y="4" width="20" height="16" rx="3" />
            <line x1="2" y1="8" x2="22" y2="8" />
            <line x1="2" y1="16" x2="22" y2="16" />
            <line x1="6" y1="4" x2="6" y2="8" />
            <line x1="12" y1="4" x2="12" y2="8" />
            <line x1="18" y1="4" x2="18" y2="8" />
            <line x1="6" y1="16" x2="6" y2="20" />
            <line x1="12" y1="16" x2="12" y2="20" />
            <line x1="18" y1="16" x2="18" y2="20" />
          </svg>
        )}

        {/* 2. Biểu tượng Hình ảnh - Đồng bộ chuẩn ThumbnailIcon Sidebar (chiếm ~60% chiều ngang, nét thanh mảnh) */}
        {normalizedType === 'image' && (
          <svg
            x="14"
            y="33"
            width="42"
            height="42"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="media-card__doc-icon-stroke"
          >
            <rect x="3" y="3" width="18" height="18" rx="4" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="m21 15-5-5L5 21" />
          </svg>
        )}

        {/* 3. Biểu tượng Tệp nén / Zip - Khóa kéo zipper chạy dọc trực tiếp trên thân tờ tài liệu */}
        {normalizedType === 'archive' && (
          <g
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="media-card__doc-icon-stroke"
          >
            {/* Đường chỉ may dọc trục khóa */}
            <line x1="35" y1="24" x2="35" y2="60" />
            {/* Các gờ răng khóa zip đối xứng */}
            <line x1="30" y1="26" x2="40" y2="26" />
            <line x1="30" y1="32" x2="40" y2="32" />
            <line x1="30" y1="38" x2="40" y2="38" />
            <line x1="30" y1="44" x2="40" y2="44" />
            <line x1="30" y1="50" x2="40" y2="50" />
            <line x1="30" y1="56" x2="40" y2="56" />
            {/* Con trượt khóa kéo (Slider) */}
            <rect x="29" y="60" width="12" height="10" rx="2.5" />
            {/* Móc kéo (Pull tab) */}
            <path d="M 32 70 L 32 78 A 3 3 0 0 0 38 78 L 38 70 Z" />
            <circle cx="35" cy="75" r="1.5" />
          </g>
        )}
      </svg>
    </div>
  );
}

export default FoldedDocIcon;
