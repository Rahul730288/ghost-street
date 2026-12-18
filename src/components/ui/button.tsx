import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-45 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-[#E5A93B] focus-visible:outline-offset-2",
  {
    variants: {
      variant: {
        default: "bg-[#C85A32] text-[#EDEAE0] hover:bg-[#D9683F] shadow-sm",
        amber: "bg-[#E5A93B] text-[#0A0B0A] hover:bg-[#F0B84E] font-semibold",
        acid: "bg-[#7FA650] text-[#0A0B0A] hover:bg-[#8FB85E] font-semibold",
        outline:
          "border border-[#2D322E] bg-[#121413] text-[#EDEAE0] hover:border-[#C85A32]/60 hover:bg-[#181B19]",
        ghost: "text-[#EDEAE0] hover:bg-[#181B19] hover:text-[#E5A93B]",
        destructive: "bg-[#8F2D22] text-[#EDEAE0] hover:bg-[#A6362A]",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 px-3 text-xs",
        lg: "h-12 px-6 text-base tracking-wide",
        icon: "h-10 w-10",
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
