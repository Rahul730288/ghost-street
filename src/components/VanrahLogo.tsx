export function VanrahLogo({
  size = "md",
}: {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
}) {
  const textClass =
    size === "sm"
      ? "text-[26px] sm:text-[29px]"
      : size === "lg"
        ? "text-4xl sm:text-5xl"
        : "text-[32px]";

  return (
    <span className="inline-flex items-baseline gap-1 select-none" aria-label="Vanrah">
      <span
        className={`font-serif-brand italic font-semibold tracking-[-0.02em] leading-none text-[var(--ink-brand)] ${textClass}`}
      >
        Vanrah
      </span>
      <span
        aria-hidden="true"
        className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent-blush-deep)] ring-2 ring-[#B4F0CB]/80 -translate-y-0.5"
      />
    </span>
  );
}
