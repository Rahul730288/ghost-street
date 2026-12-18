import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "flex h-10 w-full rounded-md border border-white/15 bg-[#0b0f17]/85 px-3 py-2 text-sm text-[#edf2f7] placeholder:text-[#7a889b]/70 focus-visible:outline-2 focus-visible:outline-[#3de8ff] focus-visible:border-[#3de8ff] disabled:cursor-not-allowed disabled:opacity-50",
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
      "flex min-h-[96px] w-full rounded-md border border-white/15 bg-[#0b0f17]/85 px-3 py-2 text-sm text-[#edf2f7] placeholder:text-[#7a889b]/70 focus-visible:outline-2 focus-visible:outline-[#3de8ff] focus-visible:border-[#3de8ff] disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";
