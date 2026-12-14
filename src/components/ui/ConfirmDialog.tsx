"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { AlertTriangle } from "lucide-react";

interface ConfirmDialogProps {
    isOpen: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
    onCancel: () => void;
    confirmText?: string;
    cancelText?: string;
    variant?: "danger" | "info";
}

export function ConfirmDialog({
    isOpen,
    title,
    description,
    onConfirm,
    onCancel,
    confirmText = "Continue",
    cancelText = "Cancel",
    variant = "info"
}: ConfirmDialogProps) {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => { document.body.style.overflow = 'unset'; }
    }, [isOpen]);

    if (!mounted || !isOpen) return null;

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
                onClick={onCancel}
            />

            {/* Modal */}
            <div className="relative w-full max-w-sm overflow-hidden rounded-2xl border-2 border-[rgba(var(--border),0.3)] bg-[rgb(var(--card))] p-6 text-[rgb(var(--card-foreground))] shadow-[0_6px_0_rgba(var(--shadow-rgb),0.14),0_24px_50px_rgba(var(--shadow-rgb),0.28)] transition-all transform scale-100 opacity-100 animate-in fade-in zoom-in-95 duration-200">
                <div className="flex flex-col items-center text-center gap-4">
                    <div className={`h-12 w-12 rounded-full flex items-center justify-center border border-current/15 ${variant === 'danger' ? 'bg-red-100 text-red-600 dark:bg-red-950/50 dark:text-red-400' : 'bg-sky-100 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400'}`}>
                        <AlertTriangle className="h-6 w-6" />
                    </div>

                    <div className="space-y-2">
                        <h3 className="text-lg font-bold text-[rgb(var(--foreground))]">
                            {title}
                        </h3>
                        <p className="text-sm text-[rgb(var(--muted-foreground))]">
                            {description}
                        </p>
                    </div>

                    <div className="flex gap-3 w-full mt-2">
                        <Button
                            variant="ghost"
                            onClick={onCancel}
                            className="flex-1 rounded-xl"
                        >
                            {cancelText}
                        </Button>
                        <Button
                            variant={variant === 'danger' ? 'destructive' : 'primary'}
                            onClick={() => { onConfirm(); onCancel(); }}
                            className="flex-1 rounded-xl"
                        >
                            {confirmText}
                        </Button>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}
