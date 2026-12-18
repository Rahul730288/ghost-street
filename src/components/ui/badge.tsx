import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-mono-tech uppercase tracking-wider",
  {
    variants: {
      variant: {
        default: "border-[#2D322E] bg-[#181B19] text-[#EDEAE0]",
        rust: "border-[#C85A32]/50 bg-[#C85A32]/15 text-[#F08C67]",
        amber: "border-[#E5A93B]/50 bg-[#E5A93B]/15 text-[#E5A93B]",
        acid: "border-[#7FA650]/50 bg-[#7FA650]/15 text-[#9CC76A]",
        muted: "border-[#262A27] bg-transparent text-[#8E9289]",
        danger: "border-[#B3392B]/60 bg-[#B3392B]/20 text-[#F28C82]",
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
