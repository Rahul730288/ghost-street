export function VanrahLogo({
  size = "md",
  showWordmark = true,
}: {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
}) {
  const iconClass =
    size === "sm" ? "h-8 w-8" : size === "lg" ? "h-11 w-11" : "h-9 w-9";
  const textClass =
    size === "sm" ? "text-lg" : size === "lg" ? "text-3xl" : "text-xl";

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={`${iconClass} shrink-0 drop-shadow-[0_6px_14px_rgba(22,163,87,0.22)]`}
        aria-hidden="true"
      >
        <rect width="64" height="64" rx="18" fill="#B4F0CB" />
        <path
          d="M17 21L30 44L47 18"
          stroke="#0C1A12"
          strokeWidth="6.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="47" cy="18" r="5" fill="#16A357" />
        <path
          d="M14 49C22 45 42 45 50 49"
          stroke="#16A357"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeOpacity="0.58"
        />
      </svg>
      {showWordmark && (
        <span
          className={`font-display font-extrabold tracking-[-0.045em] text-[var(--ink-primary)] ${textClass}`}
        >
          vanrah
        </span>
      )}
    </span>
  );
}
