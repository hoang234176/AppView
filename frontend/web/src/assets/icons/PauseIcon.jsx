export function PauseIcon({ className = '', width = 18, height = 18, ...props }) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <path d="M6 5h4v14H6z M14 5h4v14h-4z" />
    </svg>
  );
}

export default PauseIcon;
