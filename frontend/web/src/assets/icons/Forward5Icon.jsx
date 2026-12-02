export function Forward5Icon({
  className = '',
  isSpinning = false,
  onAnimationEnd,
  ...props
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <g
        className={`video-viewer-footer__ring ${isSpinning ? 'video-viewer-footer__ring--spin-forward' : ''}`.trim()}
        onAnimationEnd={onAnimationEnd}
      >
        <path d="M19.07 19.07 A 10 10 0 1 1 20.66 7" />
        <path d="M22 2.5v5h-5" />
      </g>
      <text
        x="12"
        y="12"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="8"
        fontWeight="700"
        fill="currentColor"
        stroke="none"
        fontFamily="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
      >
        5
      </text>
    </svg>
  );
}

export default Forward5Icon;
