/**
 * VolumeIcon - Biểu tượng vector thuần (Pure SVG) hiển thị mức âm lượng theo ngưỡng sắc nét
 * - Mute hoặc 0%: Củ loa + Dấu '✕' ở bên phải
 * - <= 33%: Củ loa + 1 vòng sóng
 * - 34% -> 66%: Củ loa + 2 vòng sóng
 * - 67% -> 100%: Củ loa + 3 vòng sóng
 *
 * Chỉ hiển thị thêm vòng sóng khi đạt ngưỡng, không dùng độ mờ opacity.
 * Tuân thủ Quy tắc 7 (Pure SVG Hand-crafted)
 *
 * @param {{
 *   volume?: number, // Giá trị từ 0 đến 1
 *   isMuted?: boolean,
 *   className?: string,
 *   width?: number,
 *   height?: number
 * }} props
 */
export function VolumeIcon({
  volume = 1,
  isMuted = false,
  className = '',
  width = 20,
  height = 20,
  ...props
}) {
  const effectiveVolume = isMuted ? 0 : Math.max(0, Math.min(1, Number(volume) || 0));
  const isZero = effectiveVolume === 0;
  const isLevel1 = effectiveVolume > 0;
  const isLevel2 = effectiveVolume > 0.33;
  const isLevel3 = effectiveVolume > 0.66;

  return (
    <svg
      width={width}
      height={height}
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
      {/* Thân củ loa */}
      <polygon
        points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {isZero ? (
        /* Dấu X ở bên phải loa khi mute hoặc âm lượng = 0 */
        <>
          <line x1="22" y1="9" x2="16" y2="15" />
          <line x1="16" y1="9" x2="22" y2="15" />
        </>
      ) : (
        /* Các vòng sóng sắc nét dứt khoát theo từng ngưỡng */
        <>
          {isLevel1 && <path d="M15 9.5a3.5 3.5 0 0 1 0 5" />}
          {isLevel2 && <path d="M17.5 7a7 7 0 0 1 0 10" />}
          {isLevel3 && <path d="M20 4.5a10.5 10.5 0 0 1 0 15" />}
        </>
      )}
    </svg>
  );
}

export default VolumeIcon;
