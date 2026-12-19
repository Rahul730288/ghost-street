export function VanrahLogo({
  size = "md",
  showWordmark = true,
}: {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
}) {
  const iconClass =
    size === "sm" ? "h-8 w-8" : size === "lg" ? "h-12 w-12" : "h-9 w-9";
  const textClass =
    size === "sm" ? "text-[23px]" : size === "lg" ? "text-[40px]" : "text-[27px]";

  return (
    <span className="inline-flex items-center gap-2 select-none" aria-label="Vanrah">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={`${iconClass} shrink-0 drop-shadow-[0_6px_14px_rgba(156,62,87,0.16)]`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="vrLogoBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C8F5D8" />
            <stop offset="72%" stopColor="#B4F0CB" />
            <stop offset="100%" stopColor="#FAD9E3" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="18" fill="url(#vrLogoBg)" />
        {/* Bold intertwined V + R monogram in dusty berry-rose */}
        <path
          d="M12 20L23.5 44L33 24"
          stroke="#8F3B54"
          strokeWidth="5.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M33 44V20H43.5C48.2 20 51 22.8 51 27C51 31 48.2 33.6 43.5 33.6H33M42 33.6L50.5 44"
          stroke="#8F3B54"
          strokeWidth="5.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="51" cy="14" r="3.4" fill="#C95B7A" />
        <circle cx="13" cy="49" r="2.2" fill="#16A357" />
      </svg>
      {showWordmark && (
        <>
          <span className="sr-only">Vanrah</span>
          <span
            aria-hidden="true"
            className={`font-brand font-medium tracking-[0.02em] text-[var(--ink-brand)] leading-[1.08] pb-[1px] ${textClass}`}
          >
            Vãņřáh
          </span>
        </>
      )}
    </span>
  );
}
