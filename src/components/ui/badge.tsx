import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex max-w-full flex-wrap items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-mono-tech uppercase tracking-wider break-words",
  {
    variants: {
      variant: {
        default: "border-white/15 bg-[#0a0f1c]/80 text-[#f4f7fb]",
        rust: "border-[#ff3366]/55 bg-[#ff3366]/14 text-[#ff668c]",
        amber: "border-[#ffb347]/50 bg-[#ffb347]/12 text-[#ffb347]",
        acid: "border-[#00f0ff]/60 bg-[#00f0ff]/14 text-[#00f0ff]",
        muted: "border-white/10 bg-white/[0.03] text-[#8b9bb4]",
        danger: "border-[#ff3366]/65 bg-[#ff3366]/20 text-[#ff8aa6]",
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
