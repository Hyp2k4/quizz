import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "destructive";
  size?: "sm" | "md" | "lg" | "icon";
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", ...props }, ref) => {
    const variants = {
      primary:
        "border-[rgba(var(--border),0.6)] bg-[rgb(var(--primary))] text-[rgb(var(--primary-foreground))] shadow-[0_3px_0_rgba(var(--shadow-rgb),0.28)] hover:brightness-105 active:translate-y-[2px] active:shadow-none",
      secondary:
        "border-[rgba(var(--border),0.28)] bg-[rgb(var(--secondary))] text-[rgb(var(--secondary-foreground))] shadow-[0_3px_0_rgba(var(--shadow-rgb),0.14)] hover:brightness-105 active:translate-y-[2px] active:shadow-none",
      outline:
        "border-[rgba(var(--border),0.34)] bg-[rgb(var(--card))]/75 hover:bg-[rgb(var(--secondary))]/65 text-[rgb(var(--foreground))] shadow-xs active:translate-y-[1px]",
      ghost:
        "border-transparent bg-transparent hover:bg-[rgb(var(--muted))]/65 text-[rgb(var(--foreground))] shadow-none",
      destructive:
        "border-red-900/35 bg-red-600 text-white hover:bg-red-700 shadow-[0_3px_0_rgba(127,29,29,0.3)] active:translate-y-[2px] active:shadow-none",
    };

    const sizes = {
      sm: "h-8 px-3 text-xs",
      md: "h-10 px-4 py-2",
      lg: "h-12 px-8 text-lg",
      icon: "h-10 w-10 p-2 flex items-center justify-center",
    };

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center rounded-xl border-[1.5px] font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--primary))] focus-visible:ring-offset-2 focus-visible:ring-offset-[rgb(var(--background))] disabled:pointer-events-none disabled:opacity-50 hover:-translate-y-0.5",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button };
