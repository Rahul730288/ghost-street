import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "flex h-10 w-full rounded-md border border-[#2D322E] bg-[#0A0B0A] px-3 py-2 text-sm text-[#EDEAE0] placeholder:text-[#666A63] focus-visible:outline-2 focus-visible:outline-[#E5A93B] focus-visible:border-[#E5A93B] disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "flex min-h-[96px] w-full rounded-md border border-[#2D322E] bg-[#0A0B0A] px-3 py-2 text-sm text-[#EDEAE0] placeholder:text-[#666A63] focus-visible:outline-2 focus-visible:outline-[#E5A93B] focus-visible:border-[#E5A93B] disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";
