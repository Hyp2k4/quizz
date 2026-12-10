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
        "border-[rgb(var(--border))] bg-[rgb(var(--primary))] text-[rgb(var(--primary-foreground))] shadow-[4px_4px_0_rgb(49_55_91)] hover:brightness-105",
      secondary:
        "bg-[rgb(var(--secondary))] text-[rgb(var(--secondary-foreground))] hover:bg-[rgb(var(--secondary))/80]",
      outline:
        "border border-[rgb(var(--input))] bg-transparent hover:bg-[rgb(var(--secondary))] text-[rgb(var(--foreground))]",
      ghost: "hover:bg-[rgb(var(--secondary))] text-[rgb(var(--foreground))]",
      destructive:
        "bg-red-600 text-white hover:bg-red-700 shadow-sm shadow-red-900/10",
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
          "inline-flex items-center justify-center rounded-xl border-2 border-transparent font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--primary))] focus-visible:ring-offset-2 focus-visible:ring-offset-[rgb(var(--background))] disabled:pointer-events-none disabled:opacity-50 active:translate-y-[2px] active:shadow-none hover:-translate-y-0.5",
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
