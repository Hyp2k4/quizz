"use client";

import React from "react";
import { Card } from "@/components/ui/Card";

interface HorizonWidgetProps {
    icon: React.ReactNode;
    title: string;
    value: string | number;
    hint?: string;
    accentClass?: string;
    badge?: string;
}

export function HorizonWidget({
    icon,
    title,
    value,
    hint,
    accentClass = "bg-sky-500/12 text-sky-600 dark:bg-sky-400/15 dark:text-sky-300",
    badge,
}: HorizonWidgetProps) {
    return (
        <Card className="group flex flex-row items-center gap-4 rounded-[22px] border-2 border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))] p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[rgba(var(--border),0.14)] transition-transform duration-300 group-hover:scale-105 ${accentClass}`}>
                {icon}
            </div>
            <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[rgb(var(--muted-foreground))]">
                    {title}
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-2">
                    <h4 className="text-2xl font-black tracking-tight text-[rgb(var(--foreground))]">
                        {value}
                    </h4>
                    {badge && (
                        <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-black text-emerald-700 dark:text-emerald-300">
                            {badge}
                        </span>
                    )}
                </div>
                {hint && (
                    <p className="mt-1 text-xs font-semibold text-[rgb(var(--muted-foreground))]">
                        {hint}
                    </p>
                )}
            </div>
        </Card>
    );
}
