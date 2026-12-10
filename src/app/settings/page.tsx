"use client";

import { useEffect, useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Navbar } from "@/components/layout/Navbar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent } from "@/components/ui/Card";
import { LustioMascot } from "@/components/character/LustioMascot";
import { translateUI } from "@/i18n/aiTranslation";
import { toast } from "sonner";
import { Check, Palette, Type, UserCircle } from "lucide-react";

const themes = [
    { id: "lustio", name: "Lustio Arcade", color: "bg-sky-500" },
    { id: "anonymous", name: "Anonymous", color: "bg-zinc-700" },
    { id: "ocean", name: "Ocean Pixel", color: "bg-cyan-600" },
] as const;

const fonts = [
    { id: "geist", name: "Geist", sample: "Lustio" },
    { id: "times", name: "Times New Roman", sample: "Times New Roman" },
    { id: "mono", name: "Monospace", sample: "Courier New" },
    { id: "arial", name: "Arial", sample: "Arial" },
    { id: "georgia", name: "Georgia", sample: "Georgia" },
] as const;

export default function SettingsPage() {
    const { user, userData, loading, refreshUserData, login } = useAuth();
    const { language } = useLanguage();
    const [displayName, setDisplayName] = useState("");
    const [themeTemplate, setThemeTemplate] = useState<"lustio" | "anonymous" | "ocean">("lustio");
    const [fontFamily, setFontFamily] = useState<"geist" | "times" | "mono" | "arial" | "georgia">("geist");
    const [mascotStyle, setMascotStyle] = useState<"lustio" | "anonymous">("lustio");
    const [costume, setCostume] = useState<"crown" | "scarf" | "wizard" | "ninja" | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (userData) {
            setDisplayName(userData.displayName || "");
            setThemeTemplate(userData.themeTemplate || "lustio");
            setFontFamily(userData.fontFamily || "geist");
            setMascotStyle(userData.mascotStyle || "lustio");
            setCostume(userData.equippedMascotCostume || null);
        }
    }, [userData]);

    useEffect(() => {
        document.documentElement.dataset.themeTemplate = themeTemplate;
        document.documentElement.dataset.fontFamily = fontFamily;
        localStorage.setItem("fontFamily", fontFamily);
    }, [themeTemplate, fontFamily]);

    const saveProfile = async () => {
        if (!user) return;
        const name = displayName.trim();
        if (!name) {
            toast.error(translate("Tên hiển thị không được để trống.", "Display name cannot be empty."));
            return;
        }
        setSaving(true);
        try {
            await updateDoc(doc(db, "users", user.uid), {
                displayName: name.slice(0, 40),
                themeTemplate,
                fontFamily,
                mascotStyle,
                equippedMascotCostume: costume,
            });
            document.documentElement.dataset.themeTemplate = themeTemplate;
            await refreshUserData();
            toast.success(translate("Đã lưu tùy chỉnh tài khoản.", "Account settings saved."));
        } catch (error) {
            console.error(error);
            toast.error(translate("Không thể lưu cài đặt.", "Could not save settings."));
        } finally {
            setSaving(false);
        }
    };

    const translate = (vi: string, en: string) => translateUI(language, vi, en);

    if (loading) return <div className="min-h-screen pt-32 text-center">Loading...</div>;

    return (
        <div className="min-h-screen bg-[rgb(var(--background))]">
            <Navbar />
            <main className="mx-auto max-w-4xl px-4 pb-20 pt-32 md:px-6">
                <Card className="retro-panel overflow-hidden">
                    <CardContent className="p-5 sm:p-8">
                        <div className="mb-8 flex items-center gap-4 border-b-2 border-[rgb(var(--border))]/30 pb-6">
                            <div className="flex h-16 w-16 items-center justify-center border-3 border-[rgb(var(--border))] bg-[rgb(var(--secondary))]">
                                {mascotStyle === "anonymous"
                                    ? <LustioMascot className="h-14 w-14" mood="anonymous" costume={costume} />
                                    : <LustioMascot className="h-14 w-14" mood="happy" costume={costume} />}
                            </div>
                            <div>
                                <p className="text-xs font-black uppercase tracking-[0.16em] text-sky-600">{translate("TÀI KHOẢN", "ACCOUNT")}</p>
                                <h1 className="mt-1 text-3xl font-black">{translate("Cài đặt cá nhân", "Personal settings")}</h1>
                            </div>
                        </div>

                        {!user ? (
                            <div className="py-10 text-center">
                                <p className="mb-5 text-[rgb(var(--muted-foreground))]">{translate("Đăng nhập để tùy chỉnh tài khoản.", "Sign in to customize your account.")}</p>
                                <Button onClick={() => void login()}>{translate("Đăng nhập Google", "Sign in with Google")}</Button>
                            </div>
                        ) : (
                            <div className="space-y-8">
                                <section>
                                    <div className="mb-3 flex items-center gap-2">
                                        <UserCircle className="h-5 w-5 text-sky-600" />
                                        <h2 className="font-black">{translate("Tên hiển thị", "Display name")}</h2>
                                    </div>
                                    <Input value={displayName} onChange={event => setDisplayName(event.target.value)} maxLength={40} className="h-12" />
                                </section>

                                <section>
                                    <div className="mb-4 flex items-center gap-2">
                                        <Palette className="h-5 w-5 text-violet-600" />
                                        <h2 className="font-black">{translate("Theme", "Theme")}</h2>
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-3">
                                        {themes.map(theme => (
                                            <button
                                                key={theme.id}
                                                type="button"
                                                onClick={() => setThemeTemplate(theme.id)}
                                                className={`relative rounded-2xl border-3 p-4 text-left ${themeTemplate === theme.id ? "border-sky-600 bg-sky-50 dark:bg-sky-950/30" : "border-[rgb(var(--border))]/50"}`}
                                            >
                                                <div className={`mb-3 h-10 rounded-lg ${theme.color}`} />
                                                <span className="font-black">{theme.name}</span>
                                                {themeTemplate === theme.id && <Check className="absolute right-3 top-3 h-5 w-5 text-sky-600" />}
                                            </button>
                                        ))}
                                    </div>
                                </section>

                                <section>
                                    <div className="mb-4 flex items-center gap-2">
                                        <Type className="h-5 w-5 text-emerald-600" />
                                        <h2 className="font-black">{translate("Font chữ", "Font")}</h2>
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                        {fonts.map(font => (
                                            <button
                                                key={font.id}
                                                type="button"
                                                onClick={() => setFontFamily(font.id)}
                                                className={`relative rounded-2xl border-3 p-4 text-left ${fontFamily === font.id ? "border-sky-600 bg-sky-50 dark:bg-sky-950/30" : "border-[rgb(var(--border))]/50"}`}
                                            >
                                                <span
                                                    className="mb-2 block text-xl"
                                                    style={{ fontFamily: font.id === "geist" ? "var(--font-geist-sans)" : font.id === "times" ? "'Times New Roman', serif" : font.id === "mono" ? "'Courier New', monospace" : font.id === "arial" ? "Arial, sans-serif" : "Georgia, serif" }}
                                                >
                                                    {font.sample}
                                                </span>
                                                <span className="text-xs font-bold text-[rgb(var(--muted-foreground))]">{font.name}</span>
                                                {fontFamily === font.id && <Check className="absolute right-3 top-3 h-5 w-5 text-sky-600" />}
                                            </button>
                                        ))}
                                    </div>
                                </section>

                                <section>
                                    <h2 className="mb-4 font-black">{translate("Mẫu linh vật", "Mascot style")}</h2>
                                    <div className="grid grid-cols-2 gap-4">
                                        {(["lustio", "anonymous"] as const).map(style => (
                                            <button
                                                key={style}
                                                type="button"
                                                onClick={() => setMascotStyle(style)}
                                                className={`flex items-center gap-3 rounded-2xl border-3 p-4 ${mascotStyle === style ? "border-sky-600 bg-sky-50 dark:bg-sky-950/30" : "border-[rgb(var(--border))]/50"}`}
                                            >
                                                <LustioMascot className="h-16 w-16" mood={style === "anonymous" ? "anonymous" : "happy"} />
                                                <span className="font-black">{style === "anonymous" ? "Anonymous" : "Lustio"}</span>
                                            </button>
                                        ))}
                                    </div>
                                </section>

                                <section>
                                    <h2 className="mb-4 font-black">{translate("Trang phục linh vật", "Mascot costumes")}</h2>
                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                                        {([
                                            ["none", null, "Mặc định"],
                                            ["crown", "crown", "Vương miện"],
                                            ["scarf", "scarf", "Khăn đỏ"],
                                            ["wizard", "wizard", "Phù thủy"],
                                            ["ninja", "ninja", "Ninja"],
                                        ] as const).map(([id, value, name]) => (
                                            <button
                                                key={id}
                                                type="button"
                                                onClick={() => setCostume(value)}
                                                className={`flex flex-col items-center rounded-2xl border-3 p-3 ${costume === value ? "border-sky-600 bg-sky-50 dark:bg-sky-950/30" : "border-[rgb(var(--border))]/50"}`}
                                            >
                                                <LustioMascot className="h-20 w-20" mood={mascotStyle === "anonymous" ? "anonymous" : "happy"} costume={value} />
                                                <span className="mt-2 text-xs font-black">{translate(name, name)}</span>
                                            </button>
                                        ))}
                                    </div>
                                </section>

                                <Button onClick={() => void saveProfile()} disabled={saving} className="h-12 w-full">
                                    {saving ? translate("Đang lưu...", "Saving...") : translate("Lưu thay đổi", "Save changes")}
                                </Button>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </main>
        </div>
    );
}
