import React, { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { BarChart3, History, LogOut, Palette, Shield, Sparkles } from "lucide-react-native";
import { useApp } from "../../contexts/AppContext";
import { MOBILE_THEMES } from "../../lib/themes";
import { fetchUserResults, MobileQuizResult } from "../../lib/quizService";
import { ArcadeBadge, ArcadeButton, ArcadeCard, ArcadeHeader, ArcadeInput } from "../../components/ArcadeUI";
import { GoogleSignInButton } from "../../components/GoogleSignInButton";
import { MobileBarChart } from "../../components/MobileCharts";
import { LustioMascot } from "../../components/LustioMascot";

export default function ProfileScreen() {
    const {
        tokens,
        tr,
        user,
        profile,
        isAdmin,
        loginEmail,
        registerEmail,
        logout,
        themeId,
        setThemeId,
        isDark,
        toggleDark,
        language,
        setLanguage,
    } = useApp();
    const router = useRouter();

    const [isRegister, setIsRegister] = useState(false);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [displayName, setDisplayName] = useState("");
    const [results, setResults] = useState<MobileQuizResult[]>([]);

    useEffect(() => {
        if (!user) {
            setResults([]);
            return;
        }
        fetchUserResults(user.uid).then(setResults).catch(console.error);
    }, [user]);

    const stats = useMemo(() => {
        const totalQuestions = results.reduce((s, r) => s + (r.totalQuestions || 0), 0);
        const totalCorrect = results.reduce((s, r) => s + (r.score || 0), 0);
        const accuracy = totalQuestions ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

        const now = new Date();
        const chartData = Array.from({ length: 7 }, (_, i) => {
            const d = new Date(now);
            d.setDate(d.getDate() - (6 - i));
            const label = `${d.getDate()}/${d.getMonth() + 1}`;
            const count = results.filter(r => {
                const raw = r.createdAt as { toDate?: () => Date } | undefined;
                const dt = raw?.toDate ? raw.toDate() : null;
                return dt && dt.getDate() === d.getDate() && dt.getMonth() === d.getMonth();
            }).length;
            return { label, value: count };
        });

        return { totalQuestions, totalCorrect, accuracy, attempts: results.length, chartData };
    }, [results]);

    const handleAuthSubmit = async () => {
        if (!email.trim() || !password) {
            Alert.alert(tr("Thiếu thông tin", "Missing fields"), tr("Vui lòng nhập email và mật khẩu.", "Please enter email and password."));
            return;
        }
        try {
            if (isRegister) {
                await registerEmail(email, password, displayName);
            } else {
                await loginEmail(email, password);
            }
            setPassword("");
        } catch (err) {
            Alert.alert(tr("Lỗi đăng nhập", "Auth Error"), err instanceof Error ? err.message : "Failed");
        }
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }} edges={["top"]}>
            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
                <ArcadeHeader
                    eyebrow={tr("TÀI KHOẢN & TIẾN ĐỘ", "ACCOUNT & PROGRESS")}
                    title={profile?.displayName || tr("Hồ sơ cá nhân", "Your Profile")}
                    subtitle={profile?.email || tr("Đăng nhập để đồng bộ điểm số và khóa học", "Sign in to sync your progress and quizzes")}
                    rightSlot={<LustioMascot size={54} mood="happy" />}
                />

                {/* Auth or User Learning Dashboard */}
                {!user ? (
                    <ArcadeCard style={{ marginBottom: 16, gap: 10 }}>
                        <Text style={{ fontSize: 16, fontWeight: "900", color: tokens.foreground }}>
                            {isRegister ? tr("Tạo tài khoản mới", "Create Account") : tr("Đăng nhập tài khoản", "Sign In")}
                        </Text>
                        {isRegister && (
                            <ArcadeInput
                                value={displayName}
                                onChangeText={setDisplayName}
                                placeholder={tr("Tên hiển thị...", "Display name...")}
                            />
                        )}
                        <ArcadeInput
                            value={email}
                            onChangeText={setEmail}
                            placeholder="Email..."
                            autoCapitalize="none"
                            keyboardType="email-address"
                        />
                        <ArcadeInput
                            value={password}
                            onChangeText={setPassword}
                            placeholder={tr("Mật khẩu...", "Password...")}
                            secureTextEntry
                        />
                        <ArcadeButton
                            title={isRegister ? tr("Đăng ký", "Sign Up") : tr("Đăng nhập", "Sign In")}
                            onPress={handleAuthSubmit}
                        />
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 2 }}>
                            <View style={{ flex: 1, height: 1, backgroundColor: tokens.border }} />
                            <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.mutedForeground }}>
                                {tr("HOẶC", "OR")}
                            </Text>
                            <View style={{ flex: 1, height: 1, backgroundColor: tokens.border }} />
                        </View>
                        <GoogleSignInButton />
                        <Pressable onPress={() => setIsRegister(prev => !prev)} style={{ alignItems: "center", paddingTop: 4 }}>
                            <Text style={{ fontSize: 13, fontWeight: "800", color: tokens.primary }}>
                                {isRegister
                                    ? tr("Đã có tài khoản? Đăng nhập ngay", "Already have an account? Sign in")
                                    : tr("Chưa có tài khoản? Đăng ký mới", "New here? Create an account")}
                            </Text>
                        </Pressable>
                    </ArcadeCard>
                ) : (
                    <View style={{ gap: 14, marginBottom: 16 }}>
                        {/* Admin Shortcut */}
                        {isAdmin && (
                            <ArcadeButton
                                title={tr("Mở Admin Dashboard", "Open Admin Dashboard")}
                                variant="secondary"
                                onPress={() => router.push("/admin")}
                                icon={<Shield size={18} color={tokens.secondaryForeground} />}
                            />
                        )}

                        {/* Learning KPIs */}
                        <View style={{ flexDirection: "row", gap: 10 }}>
                            <ArcadeCard style={{ flex: 1, alignItems: "center" }}>
                                <Text style={{ fontSize: 11, fontWeight: "800", color: tokens.mutedForeground }}>
                                    {tr("ĐỘ CHÍNH XÁC", "ACCURACY")}
                                </Text>
                                <Text style={{ fontSize: 26, fontWeight: "900", color: "#10b981", marginTop: 4 }}>
                                    {stats.accuracy}%
                                </Text>
                            </ArcadeCard>
                            <ArcadeCard style={{ flex: 1, alignItems: "center" }}>
                                <Text style={{ fontSize: 11, fontWeight: "800", color: tokens.mutedForeground }}>
                                    {tr("LƯỢT LÀM BÀI", "ATTEMPTS")}
                                </Text>
                                <Text style={{ fontSize: 26, fontWeight: "900", color: tokens.primary, marginTop: 4 }}>
                                    {stats.attempts}
                                </Text>
                            </ArcadeCard>
                        </View>

                        {/* 7-day SVG Bar Chart */}
                        <ArcadeCard style={{ gap: 10 }}>
                            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                                <Text style={{ fontSize: 15, fontWeight: "900", color: tokens.foreground }}>
                                    {tr("Hoạt động 7 ngày gần nhất", "7-Day Practice Activity")}
                                </Text>
                                <BarChart3 size={18} color={tokens.primary} />
                            </View>
                            <MobileBarChart data={stats.chartData} barColor={tokens.primary} />
                        </ArcadeCard>

                        <ArcadeButton
                            title={tr("Ôn lại câu hỏi đã làm sai", "Review Wrong Questions")}
                            variant="outline"
                            onPress={() => router.push("/review")}
                            icon={<History size={16} color={tokens.foreground} />}
                        />
                    </View>
                )}

                {/* Appearance & Language Settings */}
                <ArcadeCard style={{ gap: 14, marginBottom: 16 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Palette size={18} color={tokens.primary} />
                        <Text style={{ fontSize: 16, fontWeight: "900", color: tokens.foreground }}>
                            {tr("Giao diện & Ngôn ngữ", "Appearance & Language")}
                        </Text>
                    </View>

                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                        <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>
                            {tr("Chế độ tối (Dark Mode)", "Dark Mode")}
                        </Text>
                        <Switch value={isDark} onValueChange={() => void toggleDark()} />
                    </View>

                    <View style={{ flexDirection: "row", gap: 8 }}>
                        <ArcadeButton
                            title="Tiếng Việt"
                            variant={language === "vi" ? "primary" : "outline"}
                            onPress={() => void setLanguage("vi")}
                            style={{ flex: 1 }}
                        />
                        <ArcadeButton
                            title="English"
                            variant={language === "en" ? "primary" : "outline"}
                            onPress={() => void setLanguage("en")}
                            style={{ flex: 1 }}
                        />
                    </View>

                    <Text style={{ fontSize: 13, fontWeight: "800", color: tokens.mutedForeground }}>
                        {tr("9 Bộ giao diện đặc trưng", "9 Signature Themes")}
                    </Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                        {MOBILE_THEMES.map(item => {
                            const selected = themeId === item.id;
                            const preview = isDark ? item.dark : item.light;
                            return (
                                <Pressable
                                    key={item.id}
                                    onPress={() => void setThemeId(item.id)}
                                    style={{
                                        width: "48%",
                                        flexDirection: "row",
                                        alignItems: "center",
                                        gap: 8,
                                        padding: 10,
                                        borderRadius: 14,
                                        borderWidth: 2,
                                        borderColor: selected ? tokens.primary : tokens.border,
                                        backgroundColor: preview.card,
                                    }}
                                >
                                    <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: preview.primary }} />
                                    <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "800", color: preview.foreground, flex: 1 }}>
                                        {item.name}
                                    </Text>
                                    {selected && <Sparkles size={12} color={preview.primary} />}
                                </Pressable>
                            );
                        })}
                    </View>
                </ArcadeCard>

                {user && (
                    <ArcadeButton
                        title={tr("Đăng xuất", "Sign Out")}
                        variant="destructive"
                        onPress={() => void logout()}
                        icon={<LogOut size={16} color="#ffffff" />}
                    />
                )}
            </ScrollView>
        </SafeAreaView>
    );
}
