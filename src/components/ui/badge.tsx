import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex max-w-full flex-wrap items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-tight break-words",
  {
    variants: {
      variant: {
        default: "bg-[var(--bg-subtle)] text-[var(--ink-primary)] border border-[var(--border-soft)]",
        rust: "bg-[var(--accent-coral)]/12 text-[var(--accent-coral)] border border-[var(--accent-coral)]/25",
        amber: "bg-[var(--accent-amber)]/14 text-[var(--accent-amber)] border border-[var(--accent-amber)]/28",
        acid: "bg-[var(--accent-emerald)]/14 text-[var(--accent-emerald)] border border-[var(--accent-emerald)]/28",
        muted: "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-soft)]",
        danger: "bg-red-500/12 text-red-600 border border-red-500/25",
        cobalt: "bg-[var(--accent-cobalt)]/12 text-[var(--accent-cobalt)] border border-[var(--accent-cobalt)]/25",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant, className }))} {...props} />;
}
