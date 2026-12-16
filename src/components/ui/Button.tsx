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
        "border-[rgba(var(--border),0.68)] bg-[rgb(var(--primary))] text-[rgb(var(--primary-foreground))] shadow-[0_4px_0_rgba(var(--shadow-rgb),0.3)] hover:brightness-105 active:translate-y-[3px] active:shadow-none",
      secondary:
        "border-[rgba(var(--border),0.36)] bg-[rgb(var(--secondary))] text-[rgb(var(--secondary-foreground))] shadow-[0_4px_0_rgba(var(--shadow-rgb),0.18)] hover:brightness-105 active:translate-y-[3px] active:shadow-none",
      outline:
        "border-[rgba(var(--border),0.36)] bg-[rgb(var(--card))]/85 hover:bg-[rgb(var(--secondary))]/55 text-[rgb(var(--foreground))] shadow-[0_3px_0_rgba(var(--shadow-rgb),0.1)] active:translate-y-[2px] active:shadow-none",
      ghost:
        "border-transparent bg-transparent hover:bg-[rgb(var(--muted))]/65 text-[rgb(var(--foreground))] shadow-none",
      destructive:
        "border-red-900/45 bg-red-600 text-white hover:bg-red-700 shadow-[0_4px_0_rgba(127,29,29,0.34)] active:translate-y-[3px] active:shadow-none",
    };

    const sizes = {
      sm: "h-8 px-3 text-xs",
      md: "h-10 px-4 py-2 text-sm",
      lg: "h-12 px-8 text-base",
      icon: "h-10 w-10 p-2 flex items-center justify-center",
    };

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center rounded-xl border-2 font-bold tracking-tight transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--primary))] focus-visible:ring-offset-2 focus-visible:ring-offset-[rgb(var(--background))] disabled:pointer-events-none disabled:opacity-50 hover:-translate-y-0.5",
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
