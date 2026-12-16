import * as React from "react";
import { cn } from "@/lib/utils";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

const Input = React.forwardRef<HTMLInputElement, InputProps>(
    ({ className, type, ...props }, ref) => {
        return (
            <input
                type={type}
                className={cn(
                    "flex h-11 w-full rounded-xl border-2 border-[rgba(var(--input),0.32)] bg-[rgb(var(--card))] px-3.5 py-2 text-sm font-medium text-[rgb(var(--foreground))] shadow-[inset_0_2px_4px_rgba(var(--shadow-rgb),0.06)] transition-all file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-[rgb(var(--muted-foreground))]/75 focus-visible:outline-none focus-visible:border-[rgb(var(--primary))] focus-visible:ring-3 focus-visible:ring-[rgba(var(--primary),0.18)] disabled:cursor-not-allowed disabled:opacity-50",
                    className
                )}
                ref={ref}
                {...props}
            />
        );
    }
);
Input.displayName = "Input";

export { Input };
