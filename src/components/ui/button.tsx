import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-all disabled:pointer-events-none disabled:opacity-45 cursor-pointer select-none active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[var(--accent-coral)] focus-visible:outline-offset-2",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--accent-coral)] text-white hover:bg-[var(--accent-coral-hover)] shadow-[0_8px_22px_-6px_rgba(240,80,46,0.48)]",
        amber:
          "bg-[var(--accent-amber)]/15 text-[var(--accent-amber)] border border-[var(--accent-amber)]/35 hover:bg-[var(--accent-amber)]/24",
        acid:
          "bg-[var(--accent-emerald)] text-white hover:brightness-105 shadow-[0_8px_22px_-6px_rgba(20,158,99,0.42)]",
        outline:
          "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] backdrop-blur-md",
        ghost: "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]",
        destructive:
          "border border-red-500/35 bg-red-500/12 text-red-600 dark:text-red-400 hover:bg-red-500/20",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-8.5 px-3.5 text-xs",
        lg: "h-12 px-6 text-base",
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
