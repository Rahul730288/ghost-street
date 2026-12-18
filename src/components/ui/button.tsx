import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-xs sm:text-sm font-mono-tech uppercase tracking-wider transition-all disabled:pointer-events-none disabled:opacity-45 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-[#00f0ff] focus-visible:outline-offset-2",
  {
    variants: {
      variant: {
        default:
          "border border-[#00f0ff]/60 bg-[#00f0ff]/14 text-[#00f0ff] hover:bg-[#00f0ff]/24 shadow-[0_0_20px_rgba(0,240,255,0.20)]",
        amber:
          "border border-[#ff3366]/60 bg-[#ff3366]/14 text-[#ff668c] hover:bg-[#ff3366]/24",
        acid:
          "border border-[#00f0ff] bg-[#00f0ff] text-[#04050a] hover:bg-[#6ef6ff] font-semibold shadow-[0_0_24px_rgba(0,240,255,0.35)]",
        outline:
          "border border-white/15 bg-[#070a12]/75 text-[#f4f7fb] hover:border-[#00f0ff]/60 hover:text-[#00f0ff] backdrop-blur-md",
        ghost: "text-[#f4f7fb] hover:bg-white/5 hover:text-[#00f0ff]",
        destructive: "border border-[#ff3366]/55 bg-[#ff3366]/15 text-[#ff8aa6] hover:bg-[#ff3366]/25",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 px-3 text-[11px]",
        lg: "h-12 px-6 text-sm tracking-widest",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot.Root : "button";
    return <Comp ref={ref} className={cn(buttonVariants({ variant, size, className }))} {...props} />;
  }
);
Button.displayName = "Button";
