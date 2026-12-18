import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex max-w-full flex-wrap items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-mono-tech uppercase tracking-wider break-words",
  {
    variants: {
      variant: {
        default: "border-white/15 bg-[#0b0f17]/80 text-[#edf2f7]",
        rust: "border-[#ff9a3c]/50 bg-[#ff9a3c]/12 text-[#ff9a3c]",
        amber: "border-[#ff9a3c]/50 bg-[#ff9a3c]/12 text-[#ff9a3c]",
        acid: "border-[#3de8ff]/50 bg-[#3de8ff]/12 text-[#3de8ff]",
        muted: "border-white/10 bg-transparent text-[#7a889b]",
        danger: "border-[#ff5252]/55 bg-[#ff5252]/15 text-[#ff8a8a]",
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
