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
import { Check, Moon, Palette, Sun, Type, UserCircle } from "lucide-react";
import {
    DEFAULT_THEME_TEMPLATE,
    THEME_DEFINITIONS,
    isThemeTemplateId,
    type ThemeTemplateId,
} from "@/lib/themes";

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
    const [themeTemplate, setThemeTemplate] = useState<ThemeTemplateId>(() => {
        if (typeof window !== "undefined") {
            const stored = localStorage.getItem("themeTemplate");
            if (isThemeTemplateId(stored)) return stored;
        }
        return DEFAULT_THEME_TEMPLATE;
    });
    const [isDarkMode, setIsDarkMode] = useState(false);
    const [fontFamily, setFontFamily] = useState<"geist" | "times" | "mono" | "arial" | "georgia">("geist");
    const [mascotStyle, setMascotStyle] = useState<"lustio" | "anonymous">("lustio");
    const [costume, setCostume] = useState<"crown" | "scarf" | "wizard" | "ninja" | null>(null);
    const [saving, setSaving] = useState(false);

    const translate = (vi: string, en: string) => translateUI(language, vi, en);

    useEffect(() => {
        const syncMode = () => setIsDarkMode(document.documentElement.classList.contains("dark"));
        syncMode();
        const observer = new MutationObserver(syncMode);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (userData) {
            setDisplayName(userData.displayName || "");
            setThemeTemplate(
                isThemeTemplateId(userData.themeTemplate)
                    ? userData.themeTemplate
                    : DEFAULT_THEME_TEMPLATE
            );
            setFontFamily(userData.fontFamily || "geist");
            setMascotStyle(userData.mascotStyle || "lustio");
            setCostume(userData.equippedMascotCostume || null);
        }
    }, [userData]);

    useEffect(() => {
        document.documentElement.dataset.themeTemplate = themeTemplate;
        localStorage.setItem("themeTemplate", themeTemplate);
        document.documentElement.dataset.fontFamily = fontFamily;
        localStorage.setItem("fontFamily", fontFamily);
    }, [themeTemplate, fontFamily]);

    const toggleColorMode = () => {
        const nextDark = !isDarkMode;
        setIsDarkMode(nextDark);
        if (nextDark) {
            document.documentElement.classList.add("dark");
            localStorage.setItem("theme", "dark");
        } else {
            document.documentElement.classList.remove("dark");
            localStorage.setItem("theme", "light");
        }
    };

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
            localStorage.setItem("themeTemplate", themeTemplate);
            await refreshUserData();
            toast.success(translate("Đã lưu tùy chỉnh tài khoản.", "Account settings saved."));
        } catch (error) {
            console.error(error);
            toast.error(translate("Không thể lưu cài đặt.", "Could not save settings."));
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div className="min-h-screen pt-32 text-center">Loading...</div>;

    return (
        <div className="min-h-screen bg-[rgb(var(--background))]">
            <Navbar />
            <main className="mx-auto max-w-4xl px-4 pb-20 pt-32 md:px-6">
                <Card className="arcade-card relative overflow-hidden">
                    <div className="arcade-horizon-strip absolute inset-x-0 bottom-0" />
                    <CardContent className="p-5 sm:p-8">
                        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[rgba(var(--border),0.18)] pb-6">
                            <div className="flex items-center gap-4">
                                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[rgba(var(--border),0.4)] bg-[rgb(var(--secondary))] shadow-[0_3px_0_rgba(var(--shadow-rgb),0.15)]">
                                    {mascotStyle === "anonymous"
                                        ? <LustioMascot className="pixel-art h-14 w-14" mood="anonymous" costume={costume} />
                                        : <LustioMascot className="pixel-art h-14 w-14" mood="happy" costume={costume} />}
                                </div>
                                <div>
                                    <p className="text-xs font-black uppercase tracking-[0.16em] text-[rgb(var(--primary))]">{translate("TÀI KHOẢN", "ACCOUNT")}</p>
                                    <h1 className="mt-1 text-3xl font-black">{translate("Cài đặt cá nhân", "Personal settings")}</h1>
                                </div>
                            </div>

                            <Button
                                type="button"
                                variant="outline"
                                onClick={toggleColorMode}
                                className="gap-2 rounded-full px-4"
                            >
                                {isDarkMode ? <Moon className="h-4 w-4 text-sky-400" /> : <Sun className="h-4 w-4 text-amber-500" />}
                                <span>{isDarkMode ? translate("Chế độ tối", "Dark mode") : translate("Chế độ sáng", "Light mode")}</span>
                            </Button>
                        </div>

                        {!user ? (
                            <div className="space-y-8">
                                <div className="rounded-2xl border border-[rgba(var(--border),0.22)] bg-[rgb(var(--muted))]/40 p-6 text-center">
                                    <p className="mb-4 text-[rgb(var(--muted-foreground))]">{translate("Đăng nhập để lưu tùy chỉnh vào tài khoản, hoặc chọn theme dùng thử ngay bên dưới.", "Sign in to sync settings to your account, or preview themes locally below.")}</p>
                                    <Button onClick={() => void login()}>{translate("Đăng nhập Google", "Sign in with Google")}</Button>
                                </div>

                                <section>
                                    <div className="mb-4 flex items-center gap-2">
                                        <Palette className="h-5 w-5 text-[rgb(var(--primary))]" />
                                        <h2 className="font-black">{translate("Theme giao diện", "Theme presets")}</h2>
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                        {THEME_DEFINITIONS.map(theme => {
                                            const [bg, card, primary, secondary, border] = isDarkMode ? theme.swatchesDark : theme.swatchesLight;
                                            const active = themeTemplate === theme.id;
                                            return (
                                                <button
                                                    key={theme.id}
                                                    type="button"
                                                    onClick={() => setThemeTemplate(theme.id)}
                                                    className={`group relative rounded-2xl border-2 p-4 text-left transition-all ${
                                                        active
                                                            ? "border-[rgb(var(--primary))] bg-[rgba(var(--primary),0.08)] shadow-[0_4px_0_rgba(var(--shadow-rgb),0.16)]"
                                                            : "border-[rgba(var(--border),0.22)] bg-[rgb(var(--card))] hover:-translate-y-0.5 hover:border-[rgba(var(--border),0.5)]"
                                                    }`}
                                                >
                                                    <div
                                                        className="mb-3 flex h-12 items-center justify-between rounded-xl border-2 px-3"
                                                        style={{ backgroundColor: bg, borderColor: border }}
                                                    >
                                                        <div
                                                            className="flex h-7 w-20 items-center gap-1.5 rounded-lg border px-2"
                                                            style={{ backgroundColor: card, borderColor: border }}
                                                        >
                                                            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: primary }} />
                                                            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: secondary }} />
                                                            <span className="h-2 flex-1 rounded-full opacity-35" style={{ backgroundColor: border }} />
                                                        </div>
                                                        <span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: primary, color: "#fff" }}>
                                                            {theme.badge === "Original" ? translate("Gốc", "Original") : theme.source}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-black">{theme.name}</span>
                                                        {active && <Check className="h-4 w-4 shrink-0 text-[rgb(var(--primary))]" />}
                                                    </div>
                                                    <p className="mt-1 line-clamp-2 text-xs text-[rgb(var(--muted-foreground))]">
                                                        {translate(theme.descriptionVi, theme.descriptionEn)}
                                                    </p>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </section>
                            </div>
                        ) : (
                            <div className="space-y-8">
                                <section>
                                    <div className="mb-3 flex items-center gap-2">
                                        <UserCircle className="h-5 w-5 text-[rgb(var(--primary))]" />
                                        <h2 className="font-black">{translate("Tên hiển thị", "Display name")}</h2>
                                    </div>
                                    <Input value={displayName} onChange={event => setDisplayName(event.target.value)} maxLength={40} className="h-12" />
                                </section>

                                <section>
                                    <div className="mb-4 flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <Palette className="h-5 w-5 text-[rgb(var(--primary))]" />
                                            <h2 className="font-black">{translate("Theme giao diện", "Theme presets")}</h2>
                                        </div>
                                        <span className="text-xs font-semibold text-[rgb(var(--muted-foreground))]">
                                            {translate("Hỗ trợ cả Sáng & Tối", "Supports Light & Dark")}
                                        </span>
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                        {THEME_DEFINITIONS.map(theme => {
                                            const [bg, card, primary, secondary, border] = isDarkMode ? theme.swatchesDark : theme.swatchesLight;
                                            const active = themeTemplate === theme.id;
                                            return (
                                                <button
                                                    key={theme.id}
                                                    type="button"
                                                    onClick={() => setThemeTemplate(theme.id)}
                                                    className={`group relative rounded-2xl border-2 p-4 text-left transition-all ${
                                                        active
                                                            ? "border-[rgb(var(--primary))] bg-[rgba(var(--primary),0.08)] shadow-[0_4px_0_rgba(var(--shadow-rgb),0.16)]"
                                                            : "border-[rgba(var(--border),0.22)] bg-[rgb(var(--card))] hover:-translate-y-0.5 hover:border-[rgba(var(--border),0.5)]"
                                                    }`}
                                                >
                                                    <div
                                                        className="mb-3 flex h-12 items-center justify-between rounded-xl border-2 px-3"
                                                        style={{ backgroundColor: bg, borderColor: border }}
                                                    >
                                                        <div
                                                            className="flex h-7 w-20 items-center gap-1.5 rounded-lg border px-2"
                                                            style={{ backgroundColor: card, borderColor: border }}
                                                        >
                                                            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: primary }} />
                                                            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: secondary }} />
                                                            <span className="h-2 flex-1 rounded-full opacity-35" style={{ backgroundColor: border }} />
                                                        </div>
                                                        <span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: primary, color: "#fff" }}>
                                                            {theme.badge === "Original" ? translate("Gốc", "Original") : theme.source}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-black">{theme.name}</span>
                                                        {active && <Check className="h-4 w-4 shrink-0 text-[rgb(var(--primary))]" />}
                                                    </div>
                                                    <p className="mt-1 line-clamp-2 text-xs text-[rgb(var(--muted-foreground))]">
                                                        {translate(theme.descriptionVi, theme.descriptionEn)}
                                                    </p>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </section>

                                <section>
                                    <div className="mb-4 flex items-center gap-2">
                                        <Type className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                                        <h2 className="font-black">{translate("Font chữ", "Font")}</h2>
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                        {fonts.map(font => {
                                            const active = fontFamily === font.id;
                                            return (
                                                <button
                                                    key={font.id}
                                                    type="button"
                                                    onClick={() => setFontFamily(font.id)}
                                                    className={`relative rounded-2xl border-2 p-4 text-left transition-all ${
                                                        active
                                                            ? "border-[rgb(var(--primary))] bg-[rgba(var(--primary),0.08)] shadow-[0_4px_0_rgba(var(--shadow-rgb),0.14)]"
                                                            : "border-[rgba(var(--border),0.22)] hover:-translate-y-0.5 hover:border-[rgba(var(--border),0.48)]"
                                                    }`}
                                                >
                                                    <span
                                                        className="mb-2 block text-xl"
                                                        style={{ fontFamily: font.id === "geist" ? "var(--font-geist-sans)" : font.id === "times" ? "'Times New Roman', serif" : font.id === "mono" ? "'Courier New', monospace" : font.id === "arial" ? "Arial, sans-serif" : "Georgia, serif" }}
                                                    >
                                                        {font.sample}
                                                    </span>
                                                    <span className="text-xs font-bold text-[rgb(var(--muted-foreground))]">{font.name}</span>
                                                    {active && <Check className="absolute right-3 top-3 h-4 w-4 text-[rgb(var(--primary))]" />}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </section>

                                <section>
                                    <h2 className="mb-4 font-black">{translate("Mẫu linh vật", "Mascot style")}</h2>
                                    <div className="grid grid-cols-2 gap-4">
                                        {(["lustio", "anonymous"] as const).map(style => {
                                            const active = mascotStyle === style;
                                            return (
                                                <button
                                                    key={style}
                                                    type="button"
                                                    onClick={() => setMascotStyle(style)}
                                                    className={`flex items-center gap-3 rounded-2xl border-2 p-4 transition-all ${
                                                        active
                                                            ? "border-[rgb(var(--primary))] bg-[rgba(var(--primary),0.08)] shadow-[0_4px_0_rgba(var(--shadow-rgb),0.14)]"
                                                            : "border-[rgba(var(--border),0.22)] hover:-translate-y-0.5 hover:border-[rgba(var(--border),0.48)]"
                                                    }`}
                                                >
                                                    <LustioMascot className="pixel-art h-16 w-16" mood={style === "anonymous" ? "anonymous" : "happy"} />
                                                    <span className="font-black">{style === "anonymous" ? "Anonymous" : "Lustio"}</span>
                                                </button>
                                            );
                                        })}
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
                                        ] as const).map(([id, value, name]) => {
                                            const active = costume === value;
                                            return (
                                                <button
                                                    key={id}
                                                    type="button"
                                                    onClick={() => setCostume(value)}
                                                    className={`flex flex-col items-center rounded-2xl border-2 p-3 transition-all ${
                                                        active
                                                            ? "border-[rgb(var(--primary))] bg-[rgba(var(--primary),0.08)] shadow-[0_4px_0_rgba(var(--shadow-rgb),0.14)]"
                                                            : "border-[rgba(var(--border),0.22)] hover:-translate-y-0.5 hover:border-[rgba(var(--border),0.48)]"
                                                    }`}
                                                >
                                                    <LustioMascot className="pixel-art h-20 w-20" mood={mascotStyle === "anonymous" ? "anonymous" : "happy"} costume={value} />
                                                    <span className="mt-2 text-xs font-black">{translate(name, name)}</span>
                                                </button>
                                            );
                                        })}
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
