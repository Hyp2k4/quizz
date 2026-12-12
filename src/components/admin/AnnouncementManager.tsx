"use client";

import { useEffect, useState } from "react";
import { Timestamp } from "firebase/firestore";
import type { Timestamp as FirestoreTimestamp } from "firebase/firestore";
import { BellRing, Edit3, FolderOpen, Plus, Search, Trash2, UserCircle, X } from "lucide-react";
import { toast } from "sonner";
import { translateUI } from "@/i18n/aiTranslation";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { getAllUsers, UserProfile } from "@/services/adminService";
import {
    AdminAnnouncement,
    AnnouncementMeme,
    createAdminAnnouncement,
    deleteAdminAnnouncement,
    deleteAnnouncementMeme,
    getAdminAnnouncements,
    getAnnouncementMemes,
    uploadAnnouncementMemes,
    updateAdminAnnouncement
} from "@/services/announcementService";

const toDatetimeLocal = (value: FirestoreTimestamp | Date | string | null | undefined) => {
    const date = value instanceof Date
        ? value
        : typeof value === "string"
            ? new Date(value)
            : value?.toDate
                ? value.toDate()
                : null;
    if (!date || Number.isNaN(date.getTime())) return "";
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
};

const toDate = (value: FirestoreTimestamp | Date | string | null | undefined) => {
    if (!value) return null;
    if (value instanceof Date) return value;
    if (typeof value === "string") {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? null : date;
    }
    return value.toDate();
};

const getAnnouncementStatus = (item: AdminAnnouncement, language: "vi" | "en") => {
    const now = Date.now();
    const start = toDate(item.startAt)?.getTime();
    const end = toDate(item.endAt)?.getTime();

    if (!item.active) {
        return { label: translateUI(language, "Đã tắt", "Disabled"), className: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300" };
    }
    if (end && now > end) {
        return { label: translateUI(language, "Đã hết hạn", "Expired"), className: "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300" };
    }
    if (start && now < start) {
        return { label: translateUI(language, "Chờ lịch", "Scheduled"), className: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" };
    }
    return { label: translateUI(language, "Còn hạn", "Active"), className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" };
};

const formatAnnouncementTime = (value: FirestoreTimestamp | Date | string | null | undefined) => {
    const date = toDate(value);
    return date ? date.toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" }) : null;
};

export function AnnouncementManager() {
    const { user } = useAuth();
    const { language } = useLanguage();
    const [items, setItems] = useState<AdminAnnouncement[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [title, setTitle] = useState("");
    const [message, setMessage] = useState("");
    const [link, setLink] = useState("");
    const [imageUrl, setImageUrl] = useState("");
    const [active, setActive] = useState(true);
    const [audience, setAudience] = useState<"all" | "selected">("all");
    const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(new Set());
    const [users, setUsers] = useState<UserProfile[]>([]);
    const [userSearch, setUserSearch] = useState("");
    const [startAt, setStartAt] = useState("");
    const [endAt, setEndAt] = useState("");
    const [memes, setMemes] = useState<AnnouncementMeme[]>([]);
    const [uploadingMemes, setUploadingMemes] = useState(false);
    const [memeLibraryOpen, setMemeLibraryOpen] = useState(false);

    const load = async () => {
        setLoading(true);
        try {
            const [announcements, memeLibrary, allUsers] = await Promise.all([
                getAdminAnnouncements(),
                getAnnouncementMemes(),
                getAllUsers()
            ]);
            setItems(announcements);
            setMemes(memeLibrary);
            setUsers(allUsers);
        } catch (error) {
            console.error(error);
            toast.error(translateUI(language, "Không tải được danh sách thông báo", "Failed to load announcements"));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []);

    const reset = () => {
        setEditingId(null);
        setTitle("");
        setMessage("");
        setLink("");
        setImageUrl("");
        setActive(true);
        setAudience("all");
        setSelectedUserIds(new Set());
        setUserSearch("");
        setStartAt("");
        setEndAt("");
    };

    const edit = (item: AdminAnnouncement) => {
        setEditingId(item.id || null);
        setTitle(item.title);
        setMessage(item.message);
        setLink(item.link || "");
        setImageUrl(item.imageUrl || "");
        setActive(item.active);
        setAudience(item.audience || "all");
        setSelectedUserIds(new Set(item.targetUserIds || []));
        setUserSearch("");
        setStartAt(toDatetimeLocal(item.startAt));
        setEndAt(toDatetimeLocal(item.endAt));
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const uploadMemes = async (files: FileList | null) => {
        if (!files || files.length === 0) return;
        setUploadingMemes(true);
        try {
            await uploadAnnouncementMemes(Array.from(files));
            toast.success(translateUI(language, "Đã lưu ảnh vào kho meme", "Memes saved to the library"));
            await load();
        } catch (error) {
            console.error(error);
            const rawMessage = error instanceof Error ? error.message : "";
            const detail = rawMessage.includes("The specified bucket does not exist")
                ? translateUI(language, "Firebase Storage chưa được kích hoạt hoặc bucket chưa được tạo.", "Firebase Storage is not enabled or its bucket has not been created.")
                : rawMessage
                    ? `: ${rawMessage}`
                    : "";
            toast.error(`${translateUI(language, "Không thể tải ảnh lên", "Failed to upload images")}${detail}`);
        } finally {
            setUploadingMemes(false);
        }
    };

    const removeMeme = async (meme: AnnouncementMeme) => {
        if (!confirm(translateUI(language, "Xóa meme khỏi kho?", "Delete meme from library?"))) return;
        try {
            await deleteAnnouncementMeme(meme);
            setMemes(prev => prev.filter(item => item.id !== meme.id));
            if (imageUrl === meme.imageUrl) setImageUrl("");
            toast.success(translateUI(language, "Đã xóa meme", "Meme deleted"));
        } catch (error) {
            console.error(error);
            toast.error(translateUI(language, "Không thể xóa meme", "Failed to delete meme"));
        }
    };

    const save = async () => {
        if (!title.trim() || !message.trim()) {
            toast.error(translateUI(language, "Nhập tiêu đề và nội dung", "Enter a title and message"));
            return;
        }
        if (startAt && endAt && new Date(endAt).getTime() < new Date(startAt).getTime()) {
            toast.error(translateUI(language, "Thời gian kết thúc phải sau thời gian bắt đầu", "End time must be after start time"));
            return;
        }
        if (audience === "selected" && selectedUserIds.size === 0) {
            toast.error(translateUI(language, "Chọn ít nhất một tài khoản", "Select at least one account"));
            return;
        }

        setSaving(true);
        try {
            const data = {
                title: title.trim(),
                message: message.trim(),
                link: link.trim(),
                imageUrl: imageUrl.trim(),
                active,
                audience,
                targetUserIds: audience === "selected" ? Array.from(selectedUserIds) : [],
                startAt: startAt ? Timestamp.fromDate(new Date(startAt)) : null,
                endAt: endAt ? Timestamp.fromDate(new Date(endAt)) : null,
                createdBy: user?.uid || ""
            };
            if (editingId) {
                await updateAdminAnnouncement(editingId, data);
                toast.success(translateUI(language, "Đã cập nhật thông báo", "Announcement updated"));
            } else {
                await createAdminAnnouncement(data);
                toast.success(translateUI(language, "Đã phát thông báo", "Announcement published"));
            }
            reset();
            await load();
        } catch (error) {
            console.error(error);
            toast.error(translateUI(language, "Không thể lưu thông báo", "Failed to save announcement"));
        } finally {
            setSaving(false);
        }
    };

    const remove = async (item: AdminAnnouncement) => {
        if (!item.id || !confirm(translateUI(language, "Xóa thông báo này?", "Delete this announcement?"))) return;
        try {
            await deleteAdminAnnouncement(item.id);
            toast.success(translateUI(language, "Đã xóa thông báo", "Announcement deleted"));
            await load();
        } catch (error) {
            console.error(error);
            toast.error(translateUI(language, "Không thể xóa thông báo", "Failed to delete announcement"));
        }
    };

    return (
        <div className="grid grid-cols-1 xl:grid-cols-[420px_1fr] gap-6">
            <Card className="border-none bg-white dark:bg-zinc-900/70 rounded-[32px] shadow-xl h-fit">
                <CardContent className="p-6 space-y-5">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-950/40">
                            {editingId ? <Edit3 className="h-5 w-5" /> : <BellRing className="h-5 w-5" />}
                        </div>
                        <div>
                            <h2 className="font-black">{editingId ? translateUI(language, "Sửa thông báo", "Edit announcement") : translateUI(language, "Tạo thông báo", "Create announcement")}</h2>
                            <p className="text-xs text-[rgb(var(--muted-foreground))]">{translateUI(language, "Hiển thị cho mọi người dùng ứng dụng", "Visible to everyone using the app")}</p>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-xs font-black uppercase tracking-widest text-zinc-400">{translateUI(language, "Tiêu đề", "Title")}</label>
                        <input value={title} onChange={e => setTitle(e.target.value)} maxLength={120} className="w-full px-4 py-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800 border border-[rgb(var(--border))] font-bold outline-none focus:ring-2 ring-sky-500/20" />
                    </div>
                    <div className="space-y-2">
                        <label className="text-xs font-black uppercase tracking-widest text-zinc-400">{translateUI(language, "Nội dung", "Message")}</label>
                        <textarea value={message} onChange={e => setMessage(e.target.value)} maxLength={1000} rows={5} className="w-full px-4 py-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800 border border-[rgb(var(--border))] outline-none resize-none focus:ring-2 ring-sky-500/20" />
                    </div>
                    <div className="space-y-2">
                        <label className="text-xs font-black uppercase tracking-widest text-zinc-400">{translateUI(language, "Liên kết (tuỳ chọn)", "Link (optional)")}</label>
                        <input value={link} onChange={e => setLink(e.target.value)} placeholder="/courses" className="w-full px-4 py-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800 border border-[rgb(var(--border))] outline-none focus:ring-2 ring-sky-500/20" />
                    </div>
                    <div className="space-y-2">
                        <label className="text-xs font-black uppercase tracking-widest text-zinc-400">{translateUI(language, "Ảnh meme (URL tuỳ chọn)", "Meme image URL (optional)")}</label>
                        <input value={imageUrl} onChange={e => setImageUrl(e.target.value)} placeholder="https://example.com/meme.png" className="w-full px-4 py-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800 border border-[rgb(var(--border))] outline-none focus:ring-2 ring-sky-500/20" />
                    </div>
                    <div className="space-y-3">
                        <label className="text-xs font-black uppercase tracking-widest text-zinc-400">{translateUI(language, "Người nhận", "Recipients")}</label>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => setAudience("all")}
                                className={`rounded-2xl border px-3 py-3 text-sm font-black transition ${audience === "all" ? "border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/30 dark:text-sky-300" : "border-[rgb(var(--border))] text-zinc-500"}`}
                            >
                                {translateUI(language, "Tất cả tài khoản", "All accounts")}
                            </button>
                            <button
                                type="button"
                                onClick={() => setAudience("selected")}
                                className={`rounded-2xl border px-3 py-3 text-sm font-black transition ${audience === "selected" ? "border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/30 dark:text-sky-300" : "border-[rgb(var(--border))] text-zinc-500"}`}
                            >
                                {translateUI(language, "Tài khoản được chọn", "Selected accounts")}
                            </button>
                        </div>
                        {audience === "selected" && (
                            <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border))] bg-zinc-50 dark:bg-zinc-800/60">
                                <div className="relative border-b border-[rgb(var(--border))] p-2">
                                    <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                                    <input
                                        value={userSearch}
                                        onChange={e => setUserSearch(e.target.value)}
                                        placeholder={translateUI(language, "Tìm tên hoặc email...", "Search name or email...")}
                                        className="h-10 w-full rounded-xl bg-white pl-10 pr-3 text-sm outline-none dark:bg-zinc-900"
                                    />
                                </div>
                                <div className="max-h-56 overflow-y-auto p-2">
                                    {users
                                        .filter(item => {
                                            const query = userSearch.trim().toLowerCase();
                                            return !query || item.displayName?.toLowerCase().includes(query) || item.email?.toLowerCase().includes(query);
                                        })
                                        .map(item => (
                                            <label key={item.uid} className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 hover:bg-white dark:hover:bg-zinc-900">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedUserIds.has(item.uid)}
                                                    onChange={e => setSelectedUserIds(previous => {
                                                        const next = new Set(previous);
                                                        if (e.target.checked) next.add(item.uid);
                                                        else next.delete(item.uid);
                                                        return next;
                                                    })}
                                                    className="h-4 w-4"
                                                />
                                                {item.photoURL ? (
                                                    <img src={item.photoURL} alt="" className="h-8 w-8 rounded-full object-cover" />
                                                ) : (
                                                    <UserCircle className="h-8 w-8 text-zinc-400" />
                                                )}
                                                <span className="min-w-0">
                                                    <span className="block truncate text-sm font-bold">{item.displayName || translateUI(language, "Người dùng", "User")}</span>
                                                    <span className="block truncate text-[11px] text-zinc-400">{item.email}</span>
                                                </span>
                                            </label>
                                        ))}
                                    {users.length === 0 && (
                                        <p className="p-4 text-center text-xs text-zinc-400">{translateUI(language, "Không có tài khoản", "No accounts")}</p>
                                    )}
                                </div>
                                <div className="border-t border-[rgb(var(--border))] px-3 py-2 text-xs font-bold text-zinc-500">
                                    {translateUI(language, `Đã chọn ${selectedUserIds.size} tài khoản`, `Selected ${selectedUserIds.size} accounts`)}
                                </div>
                            </div>
                        )}
                    </div>
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-black uppercase tracking-widest text-zinc-400">{translateUI(language, "Kho meme thông báo", "Announcement meme library")}</label>
                            <Button type="button" variant="outline" onClick={() => setMemeLibraryOpen(true)} className="h-9 rounded-xl gap-2 px-3 text-xs font-black">
                                <FolderOpen className="h-4 w-4" />
                                {translateUI(language, "Mở kho meme", "Open meme library")}
                            </Button>
                        </div>
                        {memes.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-[rgb(var(--border))] p-4 text-center text-xs text-zinc-400">
                                {translateUI(language, "Chưa có meme trong kho", "No memes in the library")}
                            </div>
                        ) : (
                            <button type="button" onClick={() => setMemeLibraryOpen(true)} className="flex h-16 w-full items-center gap-3 rounded-2xl border border-[rgb(var(--border))] bg-zinc-50 px-3 text-left dark:bg-zinc-800">
                                {memes.slice(0, 5).map(meme => (
                                    <img key={meme.id} src={meme.imageUrl} alt="" className="h-10 w-10 rounded-lg object-cover" />
                                ))}
                                <span className="ml-auto text-xs font-black text-zinc-500">
                                    {memes.length} {translateUI(language, "meme", "memes")}
                                </span>
                            </button>
                        )}
                    </div>
                    <div className="grid grid-cols-1 gap-3">
                        <div className="space-y-2">
                            <label className="text-xs font-black uppercase tracking-widest text-zinc-400">{translateUI(language, "Bắt đầu hiển thị", "Start showing")}</label>
                            <input type="datetime-local" value={startAt} onChange={e => setStartAt(e.target.value)} className="w-full px-4 py-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800 border border-[rgb(var(--border))] font-bold outline-none" />
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs font-black uppercase tracking-widest text-zinc-400">{translateUI(language, "Kết thúc hiển thị", "Stop showing")}</label>
                            <input type="datetime-local" value={endAt} onChange={e => setEndAt(e.target.value)} className="w-full px-4 py-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800 border border-[rgb(var(--border))] font-bold outline-none" />
                        </div>
                    </div>
                    <label className="flex items-center gap-3 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800 border border-[rgb(var(--border))]">
                        <input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} className="w-4 h-4" />
                        <span className="font-bold text-sm">{translateUI(language, "Đang bật thông báo", "Announcement enabled")}</span>
                    </label>
                    <div className="flex gap-3">
                        {editingId && <Button variant="outline" className="rounded-2xl h-12 flex-1" onClick={reset}>{translateUI(language, "Huỷ", "Cancel")}</Button>}
                        <Button className="rounded-2xl h-12 flex-1" onClick={save} disabled={saving}>
                            {editingId ? <Edit3 className="h-4 w-4 mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
                            {saving ? translateUI(language, "Đang lưu...", "Saving...") : editingId ? translateUI(language, "Cập nhật", "Update") : translateUI(language, "Phát thông báo", "Publish")}
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <Card className="border-none bg-white dark:bg-zinc-900/70 rounded-[32px] shadow-xl overflow-hidden">
                <CardContent className="p-0">
                    <div className="p-6 border-b border-[rgb(var(--border))]">
                        <h2 className="font-black">{translateUI(language, "Danh sách thông báo", "Announcements")}</h2>
                    </div>
                    {loading ? (
                        <div className="p-10 text-center text-zinc-400">{translateUI(language, "Đang tải...", "Loading...")}</div>
                    ) : items.length === 0 ? (
                        <div className="p-10 text-center text-zinc-400">{translateUI(language, "Chưa có thông báo", "No announcements")}</div>
                    ) : (
                        <div className="divide-y divide-[rgb(var(--border))]">
                            {items.map(item => (
                                <div key={item.id} className="p-5 flex flex-col md:flex-row md:items-center gap-4">
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <p className="font-black truncate">{item.title}</p>
                                            {(() => {
                                                const status = getAnnouncementStatus(item, language);
                                                return (
                                                    <span className={`shrink-0 px-2 py-1 rounded-full text-[10px] font-black uppercase ${status.className}`}>
                                                        {status.label}
                                                    </span>
                                                );
                                            })()}
                                        </div>
                                        <p className="text-sm text-[rgb(var(--muted-foreground))] line-clamp-2 mt-1">{item.message}</p>
                                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-bold text-zinc-400">
                                            <span>
                                                {item.audience === "selected"
                                                    ? translateUI(language, `Gửi cho ${item.targetUserIds?.length || 0} tài khoản`, `Sent to ${item.targetUserIds?.length || 0} accounts`)
                                                    : translateUI(language, "Gửi cho tất cả tài khoản", "Sent to all accounts")}
                                            </span>
                                            <span>
                                                {translateUI(language, "Bắt đầu:", "Starts:")} {formatAnnouncementTime(item.startAt) || translateUI(language, "Ngay lập tức", "Immediately")}
                                            </span>
                                            <span>
                                                {translateUI(language, "Kết thúc:", "Ends:")} {formatAnnouncementTime(item.endAt) || translateUI(language, "Không giới hạn", "No limit")}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex gap-2 justify-end">
                                        <Button size="icon" variant="ghost" className="rounded-xl text-sky-600" onClick={() => edit(item)}><Edit3 className="h-4 w-4" /></Button>
                                        <Button size="icon" variant="ghost" className="rounded-xl text-red-500" onClick={() => remove(item)}><Trash2 className="h-4 w-4" /></Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {memeLibraryOpen && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onMouseDown={e => {
                    if (e.target === e.currentTarget) setMemeLibraryOpen(false);
                }}>
                    <div className="flex max-h-[82vh] w-full max-w-4xl flex-col overflow-hidden rounded-[32px] border border-[rgb(var(--border))] bg-white shadow-2xl dark:bg-zinc-900">
                        <div className="flex items-center justify-between border-b border-[rgb(var(--border))] p-5">
                            <div>
                                <h2 className="font-black">{translateUI(language, "Kho meme thông báo", "Announcement meme library")}</h2>
                                <p className="mt-1 text-xs text-zinc-400">{translateUI(language, "Chọn một meme hoặc tải thêm ảnh", "Choose a meme or upload more images")}</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <label className="cursor-pointer rounded-xl bg-violet-100 px-3 py-2 text-xs font-black text-violet-700 hover:bg-violet-200 dark:bg-violet-950/40 dark:text-violet-300">
                                    {uploadingMemes ? translateUI(language, "Đang tải...", "Uploading...") : translateUI(language, "Tải nhiều ảnh", "Upload images")}
                                    <input type="file" accept="image/*" multiple className="hidden" disabled={uploadingMemes} onChange={e => uploadMemes(e.target.files)} />
                                </label>
                                <button type="button" onClick={() => setMemeLibraryOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800" aria-label={translateUI(language, "Đóng kho meme", "Close meme library")}>
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        </div>

                        <div className="overflow-y-auto p-5">
                            {memes.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-[rgb(var(--border))] p-12 text-center text-sm text-zinc-400">
                                    {translateUI(language, "Chưa có meme trong kho", "No memes in the library")}
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
                                    {memes.map(meme => (
                                        <div key={meme.id} className={`group relative overflow-hidden rounded-2xl border-2 ${imageUrl === meme.imageUrl ? "border-violet-500" : "border-transparent"}`}>
                                            <button type="button" onClick={() => {
                                                setImageUrl(meme.imageUrl);
                                                setMemeLibraryOpen(false);
                                            }} className="block h-28 w-full bg-zinc-100 dark:bg-zinc-800" title={meme.name}>
                                                <img src={meme.imageUrl} alt={meme.name} className="h-full w-full object-cover" />
                                            </button>
                                            <button type="button" onClick={() => removeMeme(meme)} className="absolute right-2 top-2 hidden h-7 w-7 items-center justify-center rounded-full bg-white/95 text-red-500 shadow group-hover:flex" aria-label={translateUI(language, "Xóa meme", "Delete meme")}>
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
