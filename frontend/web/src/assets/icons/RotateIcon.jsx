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
      <path d="M4.93 19.07 A 10 10 0 1 0 3.34 7" />
      <path d="M2 2.5v5h5" />
    </svg>
  );
}

export default RotateIcon;
