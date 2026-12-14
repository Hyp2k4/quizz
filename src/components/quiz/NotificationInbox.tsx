"use client";

import { useState, useEffect, useMemo } from "react";
import { getNotifications, markNotificationAsRead, Notification, subscribeToNotifications } from "@/services/quizService";
import { useAuth } from "@/contexts/AuthContext";
import { Bell, CheckCircle2, MessageSquare, AlertTriangle, ExternalLink, Inbox, X, Clock, Flag, Gift } from "lucide-react";
import { Megaphone } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { AdminAnnouncement, subscribeToActiveAnnouncements } from "@/services/announcementService";
import { useLanguage } from "@/contexts/LanguageContext";
import { translateUI } from "@/i18n/aiTranslation";
import { getMonkoinGiftNotifications, markMonkoinGiftAsRead } from "@/services/monkoinService";
import type { MonkoinGiftNotification } from "@/services/monkoinService";

type InboxItem = {
    id: string;
    type: string;
    title: string;
    message: string;
    link?: string;
    imageUrl?: string;
    read: boolean;
    createdAt: unknown;
    source: 'global' | 'personal';
};

export function NotificationInbox() {
    const { user } = useAuth();
    const { language } = useLanguage();
    const userId = user?.uid;
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [giftNotificationsForUser, setGiftNotificationsForUser] = useState<{
        userId: string;
        notifications: MonkoinGiftNotification[];
    } | null>(null);
    const [announcements, setAnnouncements] = useState<AdminAnnouncement[]>([]);
    const [readAnnouncementIds, setReadAnnouncementIds] = useState<Set<string>>(new Set());
    const [giftNotification, setGiftNotification] = useState<Notification | null>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const mongoGiftNotifications = useMemo(
        () => userId && giftNotificationsForUser?.userId === userId
            ? giftNotificationsForUser.notifications
            : [],
        [giftNotificationsForUser, userId]
    );

    const unreadGlobalCount = announcements.filter(item => item.id && !readAnnouncementIds.has(item.id)).length;
    const unreadCount = unreadGlobalCount
        + notifications.filter(n => !n.read).length
        + mongoGiftNotifications.filter(notification => !notification.read).length;

    useEffect(() => {
        try {
            const stored = JSON.parse(localStorage.getItem("lustio_read_announcements") || "[]");
            setReadAnnouncementIds(new Set(Array.isArray(stored) ? stored : []));
        } catch {
            setReadAnnouncementIds(new Set());
        }
        return subscribeToActiveAnnouncements(items => setAnnouncements(items), error => {
            console.error("Error subscribing to admin announcements:", error);
        }, userId);
    }, [userId]);

    useEffect(() => {
        if (!user) {
            setNotifications([]);
            setGiftNotification(null);
            setLoading(false);
            return;
        }
        setLoading(true);
        return subscribeToNotifications(user.uid, items => {
            setNotifications(items);
            setLoading(false);
        }, error => {
            console.error("Error subscribing to notifications:", error);
            setLoading(false);
        });
    }, [user]);

    useEffect(() => {
        if (!userId) return;
        let active = true;
        const refreshGiftNotifications = async () => {
            try {
                const items = await getMonkoinGiftNotifications();
                if (active) setGiftNotificationsForUser({ userId, notifications: items });
            } catch (error) {
                console.error("Error loading Monkoins gift notifications:", error);
            }
        };
        void refreshGiftNotifications();
        const interval = window.setInterval(() => void refreshGiftNotifications(), 30_000);
        return () => {
            active = false;
            window.clearInterval(interval);
        };
    }, [userId]);

    useEffect(() => {
        if (giftNotification) return;
        const unreadGift = notifications.find(item => item.type === "monkoin_gift" && !item.read)
            || mongoGiftNotifications.find(item => !item.read);
        if (unreadGift) setGiftNotification(unreadGift);
    }, [notifications, mongoGiftNotifications, giftNotification]);

    const loadNotifications = async () => {
        if (!user) return;
        setLoading(true);
        try {
            const data = await getNotifications(user.uid);
            setNotifications(data);
        } catch (error) {
            console.error("Error loading notifications:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleMarkPersonalAsRead = async (id: string) => {
        setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
        try {
            if (mongoGiftNotifications.some(item => item.id === id)) {
                setGiftNotificationsForUser(current => current
                    ? {
                        ...current,
                        notifications: current.notifications.map(item => item.id === id ? { ...item, read: true } : item),
                    }
                    : current);
                await markMonkoinGiftAsRead(id);
            } else {
                await markNotificationAsRead(id);
            }
        } catch (error) {
            console.error("Error marking as read:", error);
        }
    };

    const dismissGiftPopup = async () => {
        const notificationId = giftNotification?.id;
        setGiftNotification(null);
        if (notificationId) await handleMarkPersonalAsRead(notificationId);
    };

    const handleMarkAnnouncementAsRead = (id: string) => {
        setReadAnnouncementIds(prev => {
            const next = new Set(prev);
            next.add(id);
            localStorage.setItem("lustio_read_announcements", JSON.stringify([...next]));
            return next;
        });
    };

    const getIcon = (type: string) => {
        switch (type) {
            case 'quiz_complete': return <CheckCircle2 className="h-4 w-4 text-green-500" />;
            case 'comment': return <MessageSquare className="h-4 w-4 text-blue-500" />;
            case 'missing_answer': return <AlertTriangle className="h-4 w-4 text-amber-500" />;
            case 'report': return <Flag className="h-4 w-4 text-red-500" />;
            case 'admin_announcement': return <Megaphone className="h-4 w-4 text-violet-500" />;
            case 'admin_message': return <MessageSquare className="h-4 w-4 text-emerald-500" />;
            default: return <Bell className="h-4 w-4 text-sky-500" />;
        }
    };

    const formatDate = (date: unknown) => {
        if (!date) return "";
        const timestamp = date as { toDate?: () => Date };
        const d = timestamp.toDate ? timestamp.toDate() : new Date(date as string | number | Date);
        return d.toLocaleDateString("vi-VN", { hour: '2-digit', minute: '2-digit' });
    };

    const inboxItems: InboxItem[] = [
        ...announcements
            .filter(item => item.id)
            .map(item => ({
                id: item.id!,
                type: 'admin_announcement',
                title: item.title,
                message: item.message,
                link: item.link,
                imageUrl: item.imageUrl,
                read: readAnnouncementIds.has(item.id!),
                createdAt: item.createdAt,
                source: 'global' as const
            })),
        ...notifications.map(item => ({
            id: item.id!,
            type: item.type,
            title: item.title,
            message: item.message,
            link: item.link,
            read: item.read,
            createdAt: item.createdAt,
            source: 'personal' as const
        })),
        ...mongoGiftNotifications.map(item => ({
            id: item.id,
            type: item.type,
            title: item.title,
            message: item.message,
            link: item.link,
            read: item.read,
            createdAt: item.createdAt,
            source: 'personal' as const
        }))
    ];

    return (
        <div className="relative">
            <Button 
                variant="ghost" 
                size="icon" 
                onClick={() => setIsOpen(!isOpen)} 
                className={`rounded-full relative ${isOpen ? 'bg-sky-50 dark:bg-sky-950/20' : ''}`}
            >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white ring-2 ring-white dark:ring-zinc-900 animate-pulse">
                        {unreadCount}
                    </span>
                )}
            </Button>

            <AnimatePresence>
                {isOpen && (
                    <>
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsOpen(false)}
                            className="fixed inset-0 z-[100]"
                        />
                        <motion.div 
                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 10, scale: 0.95 }}
                            className="absolute right-0 mt-3 w-80 md:w-96 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl shadow-2xl z-[101] overflow-hidden"
                        >
                            {/* Header */}
                            <div className="p-4 border-b dark:border-zinc-800 bg-sky-50/50 dark:bg-sky-950/10 flex justify-between items-center">
                                <h3 className="font-bold flex items-center gap-2">
                                    <Inbox className="h-4 w-4" /> Thông báo Monkey Quizzes
                                </h3>
                                <button onClick={() => setIsOpen(false)} className="text-zinc-400 hover:text-zinc-600">
                                    <X className="h-4 w-4" />
                                </button>
                            </div>

                            {/* List */}
                            <div className="max-h-[70vh] overflow-y-auto">
                                {loading && inboxItems.length === 0 ? (
                                    <div className="p-8 text-center text-zinc-400 text-sm">Đang tải bản tin...</div>
                                ) : inboxItems.length === 0 ? (
                                    <div className="p-8 text-center text-zinc-400">
                                        <Bell className="h-8 w-8 mx-auto mb-2 opacity-20" />
                                        <p className="text-sm">Bạn chưa có thông báo nào mới.</p>
                                    </div>
                                ) : (
                                    <div className="divide-y dark:divide-zinc-800">
                                        {inboxItems.map((notif) => (
                                            <div 
                                                key={notif.id} 
                                                onMouseEnter={() => {
                                                    if (notif.read) return;
                                                    if (notif.source === 'global') handleMarkAnnouncementAsRead(notif.id);
                                                    else handleMarkPersonalAsRead(notif.id);
                                                }}
                                                className={`p-4 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/50 relative group ${!notif.read ? 'bg-sky-50/20 dark:bg-sky-900/5' : ''}`}
                                            >
                                                {!notif.read && (
                                                    <span className="absolute top-4 right-4 h-2 w-2 rounded-full bg-sky-500" />
                                                )}
                                                <div className="flex gap-3">
                                                    {notif.source === 'global' && notif.imageUrl ? (
                                                        <img src={notif.imageUrl} alt="" className="h-10 w-10 rounded-xl object-cover border border-[rgb(var(--border))] shrink-0" />
                                                    ) : (
                                                        <div className="h-8 w-8 rounded-full bg-white dark:bg-zinc-800 border dark:border-zinc-700 flex items-center justify-center shrink-0 shadow-sm">
                                                            {getIcon(notif.type)}
                                                        </div>
                                                    )}
                                                    <div className="flex-1 min-w-0">
                                                        <p className={`text-sm font-bold truncate ${!notif.read ? 'text-sky-600' : ''}`}>{notif.title}</p>
                                                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2">{notif.message}</p>
                                                        <div className="flex items-center justify-between mt-3">
                                                            <span className="text-[10px] text-zinc-400 flex items-center gap-1">
                                                                <Clock className="h-3 w-3" />
                                                                {formatDate(notif.createdAt)}
                                                            </span>
                                                            {notif.link ? (
                                                                <Link href={notif.link} onClick={() => setIsOpen(false)}>
                                                                    <Button variant="ghost" size="sm" className="h-7 text-[10px] gap-1 px-2 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity">
                                                                        {notif.type === 'report' ? (user?.uid ? 'Xem báo cáo' : 'View Report') : 'Xem chi tiết'} <ExternalLink className="h-3 w-3" />
                                                                    </Button>
                                                                </Link>
                                                            ) : null}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Footer */}
                            {inboxItems.length > 0 && (
                                <div className="p-3 border-t dark:border-zinc-800 text-center">
                                    <button 
                                        onClick={loadNotifications}
                                        className="text-[10px] font-bold text-zinc-400 hover:text-sky-500 uppercase tracking-widest"
                                    >
                                        Làm mới thông báo
                                    </button>
                                </div>
                            )}
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
            <AnimatePresence>
                {giftNotification && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
                        onClick={() => void dismissGiftPopup()}
                    >
                        <motion.div
                            initial={{ opacity: 0, y: 18, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 12, scale: 0.96 }}
                            onClick={event => event.stopPropagation()}
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="monkoin-gift-title"
                            className="w-full max-w-md rounded-3xl border border-amber-200 bg-[rgb(var(--card))] p-6 shadow-2xl dark:border-amber-900/50"
                        >
                            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-900/30">
                                <Gift className="h-7 w-7" />
                            </div>
                            <h2 id="monkoin-gift-title" className="text-center text-xl font-black">
                                {translateUI(language, "Bạn đã nhận được quà từ hệ thống", "You received a gift from the system")}
                            </h2>
                            <p className="mt-2 text-center text-sm text-[rgb(var(--muted-foreground))]">
                                {giftNotification.message}
                            </p>
                            {giftNotification.promoCode && (
                                <div className="my-5 rounded-2xl border border-dashed border-amber-400 bg-amber-50 px-4 py-3 text-center font-mono text-lg font-black tracking-widest dark:bg-amber-950/20">
                                    {giftNotification.promoCode}
                                </div>
                            )}
                            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                                <Link
                                    href={giftNotification.link || `/?code=${encodeURIComponent(giftNotification.promoCode || "")}`}
                                    onClick={() => void dismissGiftPopup()}
                                    className="flex-1"
                                >
                                    <Button className="w-full rounded-xl">
                                        {translateUI(language, "Nhập code nhận quà", "Redeem your gift")}
                                    </Button>
                                </Link>
                                <Button type="button" variant="outline" onClick={() => void dismissGiftPopup()} className="rounded-xl">
                                    {translateUI(language, "Để sau", "Later")}
                                </Button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
