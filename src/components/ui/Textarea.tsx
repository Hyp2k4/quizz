import * as React from "react";
import { cn } from "@/lib/utils";

export interface TextareaProps
    extends React.TextareaHTMLAttributes<HTMLTextAreaElement> { }

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
    ({ className, ...props }, ref) => {
        return (
            <textarea
                className={cn(
                    "flex min-h-[80px] w-full rounded-xl border-[1.5px] border-[rgba(var(--input),0.32)] bg-[rgb(var(--card))] px-3.5 py-2.5 text-sm text-[rgb(var(--foreground))] shadow-[inset_0_1px_2px_rgba(var(--shadow-rgb),0.06)] transition-all placeholder:text-[rgb(var(--muted-foreground))]/75 focus-visible:outline-none focus-visible:border-[rgb(var(--primary))] focus-visible:ring-3 focus-visible:ring-[rgba(var(--primary),0.18)] disabled:cursor-not-allowed disabled:opacity-50",
                    className
                )}
                ref={ref}
                {...props}
            />
        );
    }
);
Textarea.displayName = "Textarea";

export { Textarea };
