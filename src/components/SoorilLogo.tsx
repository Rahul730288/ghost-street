export function SoorilLogo({
  size = "md",
  showWordmark = true,
}: {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
}) {
  const iconClass =
    size === "sm" ? "h-7 w-7" : size === "lg" ? "h-10 w-10" : "h-8 w-8";
  const textClass =
    size === "sm"
      ? "text-base"
      : size === "lg"
        ? "text-2xl"
        : "text-lg";

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={`${iconClass} shrink-0 drop-shadow-[0_4px_12px_rgba(240,80,46,0.28)]`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="soorilLogoGrad" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF6B3D" />
            <stop offset="100%" stopColor="#F0A52E" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="18" fill="url(#soorilLogoGrad)" />
        <circle cx="32" cy="34" r="18" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="3" />
        <path
          d="M18 34C18 26.268 24.268 20 32 20C39.732 20 46 26.268 46 34"
          stroke="#FFFFFF"
          strokeWidth="3.8"
          strokeLinecap="round"
        />
        <path
          d="M24 34C24 29.582 27.582 26 32 26C36.418 26 40 29.582 40 34"
          stroke="#FFFFFF"
          strokeWidth="3.8"
          strokeLinecap="round"
        />
        <circle cx="32" cy="36" r="5" fill="#FFFFFF" />
        <circle cx="44" cy="19" r="3.2" fill="#FFF4DC" />
      </svg>
      {showWordmark && (
        <span
          className={`font-display font-extrabold tracking-[-0.04em] text-[var(--ink-primary)] ${textClass}`}
        >
          sooril
        </span>
      )}
    </span>
  );
}
