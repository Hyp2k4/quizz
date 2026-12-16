"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface ArcadePageHeaderProps {
    eyebrow?: string;
    title: string;
    description?: string;
    icon?: React.ReactNode;
    actions?: React.ReactNode;
    stats?: Array<{
        label: string;
        value: string | number;
        accent?: string;
    }>;
    className?: string;
}

export function ArcadePageHeader({
    eyebrow,
    title,
    description,
    icon,
    actions,
    stats,
    className,
}: ArcadePageHeaderProps) {
    return (
        <section
            className={cn(
                "arcade-card relative overflow-hidden p-6 sm:p-8",
                className
            )}
        >
            <div className="pointer-events-none absolute inset-0 retro-grid opacity-35" />

            <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-start gap-4">
                    {icon && (
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-[rgba(var(--border),0.3)] bg-[rgb(var(--secondary))]/80 text-[rgb(var(--secondary-foreground))] shadow-[0_4px_0_rgba(var(--shadow-rgb),0.14)]">
                            {icon}
                        </div>
                    )}
                    <div className="min-w-0">
                        {eyebrow && (
                            <span className="arcade-badge mb-2 bg-[rgb(var(--primary))]/12 px-3 py-1 text-[11px] uppercase text-[rgb(var(--primary))]">
                                {eyebrow}
                            </span>
                        )}
                        <h1 className="text-2xl font-black tracking-tight text-[rgb(var(--foreground))] sm:text-4xl">
                            {title}
                        </h1>
                        {description && (
                            <p className="mt-1.5 max-w-2xl text-sm font-medium text-[rgb(var(--muted-foreground))] sm:text-base">
                                {description}
                            </p>
                        )}
                    </div>
                </div>

                {actions && (
                    <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                        {actions}
                    </div>
                )}
            </div>

            {stats && stats.length > 0 && (
                <div className="relative z-10 mt-6 grid grid-cols-2 gap-3 border-t-2 border-[rgba(var(--border),0.14)] pt-5 sm:grid-cols-4">
                    {stats.map(stat => (
                        <div
                            key={stat.label}
                            className="rounded-2xl border border-[rgba(var(--border),0.18)] bg-[rgb(var(--background))]/65 px-4 py-3"
                        >
                            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[rgb(var(--muted-foreground))]">
                                {stat.label}
                            </p>
                            <p className={cn("mt-0.5 text-xl font-black text-[rgb(var(--foreground))]", stat.accent)}>
                                {stat.value}
                            </p>
                        </div>
                    ))}
                </div>
            )}

            <div className="arcade-horizon-strip absolute inset-x-0 bottom-0" />
        </section>
    );
}
