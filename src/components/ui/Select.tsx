import * as React from "react";
import { cn } from "@/lib/utils";
import { ChevronDown } from "lucide-react";

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {}

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <div className="relative">
        <select
          className={cn(
            "flex h-10 w-full appearance-none rounded-xl border-[1.5px] border-[rgba(var(--input),0.32)] bg-[rgb(var(--card))] px-3.5 py-2 pr-9 text-sm text-[rgb(var(--foreground))] shadow-[inset_0_1px_2px_rgba(var(--shadow-rgb),0.06)] transition-all focus-visible:outline-none focus-visible:border-[rgb(var(--primary))] focus-visible:ring-3 focus-visible:ring-[rgba(var(--primary),0.18)] disabled:cursor-not-allowed disabled:opacity-50",
            className
          )}
          ref={ref}
          {...props}
        >
          {children}
        </select>
        <ChevronDown className="absolute right-3 top-3 h-4 w-4 opacity-50 pointer-events-none" />
      </div>
    );
  }
);
Select.displayName = "Select";

export { Select };
