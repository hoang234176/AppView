export function RotateIcon({ className = '', ...props }) {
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
      <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.85 1.04 6.54 2.73L21 8" />
      <path d="M21 3v5h-5" />
    </svg>
  );
}

export default RotateIcon;
