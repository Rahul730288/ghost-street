import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-xs sm:text-sm font-mono-tech uppercase tracking-wider transition-all disabled:pointer-events-none disabled:opacity-45 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-[#3de8ff] focus-visible:outline-offset-2",
  {
    variants: {
      variant: {
        default:
          "border border-[#3de8ff]/60 bg-[#3de8ff]/15 text-[#3de8ff] hover:bg-[#3de8ff]/25 shadow-[0_0_20px_rgba(61,232,255,0.18)]",
        amber:
          "border border-[#ff9a3c]/60 bg-[#ff9a3c]/15 text-[#ff9a3c] hover:bg-[#ff9a3c]/25",
        acid:
          "border border-[#3de8ff]/70 bg-[#3de8ff] text-[#06080d] hover:bg-[#6ef0ff] font-semibold",
        outline:
          "border border-white/15 bg-[#06080d]/75 text-[#edf2f7] hover:border-[#3de8ff]/55 hover:text-[#3de8ff] backdrop-blur-md",
        ghost: "text-[#edf2f7] hover:bg-white/5 hover:text-[#3de8ff]",
        destructive: "border border-[#ff5252]/50 bg-[#ff5252]/15 text-[#ff8a8a] hover:bg-[#ff5252]/25",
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
