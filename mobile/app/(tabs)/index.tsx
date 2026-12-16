import React, { useEffect, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { BookOpen, Brain, Coins, Key, Layers, Mic, PlusCircle, Sparkles, Trophy } from "lucide-react-native";
import { useApp } from "../../contexts/AppContext";
import { ArcadeBadge, ArcadeButton, ArcadeCard, ArcadeInput, WinterHero } from "../../components/ArcadeUI";
import { fetchPublicQuizzes, findQuizByAccessCode, MobileQuiz } from "../../lib/quizService";

export default function HomeScreen() {
    const { tokens, tr, profile, guestName, setGuestName } = useApp();
    const router = useRouter();
    const [featured, setFeatured] = useState<MobileQuiz[]>([]);
    const [refreshing, setRefreshing] = useState(false);
    const [accessCode, setAccessCode] = useState("");
    const [guestInput, setGuestInput] = useState(guestName);

    const loadFeatured = async () => {
        setRefreshing(true);
        try {
            const list = await fetchPublicQuizzes();
            const sorted = [...list].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 6);
            setFeatured(sorted);
        } catch (err) {
            console.error("Failed to load featured quizzes:", err);
        } finally {
            setRefreshing(false);
        }
    };

    useEffect(() => {
        void loadFeatured();
    }, []);

    const handleJoinCode = async () => {
        if (!accessCode.trim()) return;
        const quiz = await findQuizByAccessCode(accessCode);
        if (!quiz) {
            Alert.alert(tr("Không tìm thấy", "Not found"), tr("Mã truy cập không hợp lệ.", "Invalid access code."));
            return;
        }
        router.push(`/quiz/${quiz.id}`);
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }} edges={["top"]}>
            <ScrollView
                contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadFeatured} />}
            >
                {/* Top brand bar */}
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                    <View>
                        <Text style={{ fontSize: 20, fontWeight: "900", color: tokens.foreground }}>Monkey Quizzes</Text>
                        <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.mutedForeground }}>
                            {profile ? `${tr("Xin chào", "Hi")}, ${profile.displayName}` : guestName ? `${tr("Khách", "Guest")}: ${guestName}` : tr("Học tập kiểu Arcade", "Arcade Learning")}
                        </Text>
                    </View>
                    <Pressable
                        onPress={() => router.push("/(tabs)/shop")}
                        style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 6,
                            backgroundColor: tokens.card,
                            borderWidth: 2,
                            borderColor: tokens.border,
                            borderRadius: 999,
                            paddingHorizontal: 12,
                            paddingVertical: 6,
                        }}
                    >
                        <Coins size={16} color="#f59e0b" />
                        <Text style={{ fontSize: 13, fontWeight: "900", color: tokens.foreground }}>
                            {(profile?.snowyCoins ?? 0).toLocaleString("vi-VN")}
                        </Text>
                    </Pressable>
                </View>

                {/* Signature Lustio Winter Hero */}
                <WinterHero
                    badge={tr("NỀN TẢNG ÔN THI & QUIZ", "INTERACTIVE QUIZ PLATFORM")}
                    title={tr("Học thông minh,\nchinh phục mọi kỳ thi", "Learn smarter,\nace every exam")}
                    subtitle={tr(
                        "Luyện trắc nghiệm, thẻ ghi nhớ, thi thử bấm giờ và lớp học trực tuyến cùng Monkey.",
                        "Practice quizzes, flashcards, timed mock exams, and live classrooms."
                    )}
                >
                    <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
                        <ArcadeButton
                            title={tr("Khám phá ngay", "Explore Quizzes")}
                            variant="secondary"
                            onPress={() => router.push("/(tabs)/courses")}
                            style={{ flex: 1 }}
                            icon={<Sparkles size={16} color={tokens.secondaryForeground} />}
                        />
                        <ArcadeButton
                            title={tr("Tạo Quiz", "Create Quiz")}
                            variant="primary"
                            onPress={() => router.push("/builder")}
                            icon={<PlusCircle size={16} color={tokens.primaryForeground} />}
                        />
                    </View>
                </WinterHero>

                {/* Quick Access Code & Guest Name */}
                <ArcadeCard style={{ marginBottom: 16, gap: 10 }}>
                    <Text style={{ fontSize: 13, fontWeight: "900", color: tokens.foreground }}>
                        {tr("Vào nhanh bằng mã bài Quiz", "Quick Join with Access Code")}
                    </Text>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                        <ArcadeInput
                            value={accessCode}
                            onChangeText={t => setAccessCode(t.toUpperCase())}
                            placeholder={tr("Nhập mã truy cập...", "Enter access code...")}
                            style={{ flex: 1 }}
                        />
                        <ArcadeButton
                            title={tr("Vào", "Join")}
                            onPress={handleJoinCode}
                            icon={<Key size={16} color={tokens.primaryForeground} />}
                        />
                    </View>
                    {!profile && (
                        <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
                            <ArcadeInput
                                value={guestInput}
                                onChangeText={setGuestInput}
                                placeholder={tr("Tên khách để lưu điểm...", "Guest name for scores...")}
                                style={{ flex: 1 }}
                            />
                            <ArcadeButton
                                title={tr("Lưu", "Save")}
                                variant="outline"
                                onPress={() => {
                                    void setGuestName(guestInput.trim());
                                    Alert.alert("OK", tr("Đã lưu tên khách!", "Guest name saved!"));
                                }}
                            />
                        </View>
                    )}
                </ArcadeCard>

                {/* Learning Mode Highlights */}
                <Text style={{ fontSize: 16, fontWeight: "900", color: tokens.foreground, marginBottom: 10 }}>
                    {tr("Chế độ học nổi bật", "Learning Modes")}
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 20 }}>
                    {[
                        { icon: Layers, label: tr("Thẻ ghi nhớ", "Flashcards"), color: "#f59e0b" },
                        { icon: Trophy, label: tr("Thi thử bấm giờ", "Mock Exam"), color: "#ef4444" },
                        { icon: Mic, label: tr("Lớp học nhóm", "Classroom"), color: "#10b981" },
                        { icon: Brain, label: tr("Ôn câu hay sai", "Wrong Review"), color: "#8b5cf6" },
                    ].map(item => (
                        <ArcadeCard key={item.label} style={{ width: "48%", padding: 12, gap: 6 }}>
                            <item.icon size={20} color={item.color} />
                            <Text style={{ fontSize: 13, fontWeight: "900", color: tokens.foreground }}>{item.label}</Text>
                        </ArcadeCard>
                    ))}
                </View>

                {/* Popular Quizzes */}
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                    <Text style={{ fontSize: 18, fontWeight: "900", color: tokens.foreground }}>
                        {tr("Quiz được yêu thích", "Popular Quizzes")}
                    </Text>
                    <Pressable onPress={() => router.push("/(tabs)/courses")}>
                        <Text style={{ fontSize: 13, fontWeight: "800", color: tokens.primary }}>
                            {tr("Xem tất cả", "View all")}
                        </Text>
                    </Pressable>
                </View>

                <View style={{ gap: 12 }}>
                    {featured.map(quiz => (
                        <Pressable key={quiz.id} onPress={() => router.push(`/quiz/${quiz.id}`)}>
                            <ArcadeCard style={{ gap: 8 }}>
                                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                                    <ArcadeBadge label={quiz.subject || tr("Tổng hợp", "General")} />
                                    <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.mutedForeground }}>
                                        {quiz.views || 0} {tr("lượt xem", "views")}
                                    </Text>
                                </View>
                                <Text style={{ fontSize: 16, fontWeight: "900", color: tokens.foreground }}>{quiz.title}</Text>
                                {!!quiz.description && (
                                    <Text numberOfLines={2} style={{ fontSize: 13, color: tokens.mutedForeground }}>
                                        {quiz.description}
                                    </Text>
                                )}
                                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                                    <BookOpen size={14} color={tokens.primary} />
                                    <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.primary }}>
                                        {quiz.questions?.length || 0} {tr("câu hỏi", "questions")}
                                    </Text>
                                </View>
                            </ArcadeCard>
                        </Pressable>
                    ))}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}
