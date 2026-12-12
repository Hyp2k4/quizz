"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { ExternalLink, Megaphone, X } from "lucide-react";
import { AdminAnnouncement, subscribeToActiveAnnouncements } from "@/services/announcementService";
import { useAuth } from "@/contexts/AuthContext";

export function GlobalAnnouncementToast() {
    const { user } = useAuth();
    const knownIds = useRef<Set<string>>(new Set());

    useEffect(() => {
        let hiddenIds = new Set<string>();
        try {
            const stored = JSON.parse(sessionStorage.getItem("lustio_hidden_announcements") || "[]");
            hiddenIds = new Set(Array.isArray(stored) ? stored : []);
        } catch {
            hiddenIds = new Set();
        }

        return subscribeToActiveAnnouncements(items => {
            items.forEach(item => {
                if (!item.id || knownIds.current.has(item.id) || hiddenIds.has(item.id)) return;
                knownIds.current.add(item.id);

                toast.custom((toastId) => (
                    <div className="w-[min(94vw,560px)] overflow-hidden rounded-[28px] border border-violet-200/70 bg-white shadow-[0_24px_70px_rgba(76,29,149,0.28)] dark:border-violet-800/60 dark:bg-zinc-900">
                        <div className="flex gap-4 p-5">
                            {item.imageUrl ? (
                                <img src={item.imageUrl} alt="" className="h-24 w-24 shrink-0 rounded-2xl object-cover border border-[rgb(var(--border))]" />
                            ) : (
                                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-600 dark:bg-violet-950/50">
                                    <Megaphone className="h-8 w-8" />
                                </div>
                            )}
                            <div className="min-w-0 flex-1">
                                <p className="text-lg font-black text-violet-700 dark:text-violet-300">{item.title}</p>
                                <p className="mt-2 line-clamp-4 text-sm leading-6 text-zinc-600 dark:text-zinc-300">{item.message}</p>
                                {item.link ? (
                                    <button
                                        onClick={() => {
                                            toast.dismiss(toastId);
                                            window.location.assign(item.link!);
                                        }}
                                        className="mt-3 flex items-center gap-1.5 text-sm font-black text-violet-600 hover:text-violet-700"
                                    >
                                        Xem chi tiết <ExternalLink className="h-3 w-3" />
                                    </button>
                                ) : null}
                            </div>
                            <button
                                onClick={() => toast.dismiss(toastId)}
                                className="h-8 w-8 shrink-0 rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
                                aria-label="Đóng thông báo"
                            >
                                <X className="mx-auto h-4 w-4" />
                            </button>
                        </div>
                        <button
                            onClick={() => {
                                hiddenIds.add(item.id!);
                                sessionStorage.setItem("lustio_hidden_announcements", JSON.stringify([...hiddenIds]));
                                toast.dismiss(toastId);
                            }}
                            className="w-full border-t border-violet-100 px-5 py-3 text-center text-xs font-black text-zinc-500 hover:bg-violet-50 hover:text-violet-700 dark:border-zinc-800 dark:hover:bg-violet-950/20"
                        >
                            Không hiện lại trong lần truy cập này
                        </button>
                    </div>
                ), { duration: Infinity, position: "top-right" });
            });
        }, error => console.error("Error subscribing to announcement toasts:", error), user?.uid);
    }, [user?.uid]);

    return null;
}
