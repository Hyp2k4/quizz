import React, { useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { BookOpen, PlusCircle, Search } from "lucide-react-native";
import { useApp } from "../../contexts/AppContext";
import { ArcadeBadge, ArcadeButton, ArcadeCard, ArcadeHeader, ArcadeInput } from "../../components/ArcadeUI";
import { fetchMyQuizzes, fetchPublicQuizzes, MobileQuiz } from "../../lib/quizService";

export default function CoursesScreen() {
    const { tokens, tr, user } = useApp();
    const router = useRouter();
    const [tab, setTab] = useState<"public" | "mine">("public");
    const [publicQuizzes, setPublicQuizzes] = useState<MobileQuiz[]>([]);
    const [myQuizzes, setMyQuizzes] = useState<MobileQuiz[]>([]);
    const [search, setSearch] = useState("");
    const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    const loadData = async () => {
        setRefreshing(true);
        try {
            const pub = await fetchPublicQuizzes();
            setPublicQuizzes(pub);
            if (user) {
                const mine = await fetchMyQuizzes(user.uid);
                setMyQuizzes(mine);
            }
        } catch (err) {
            console.error("Failed to load courses:", err);
        } finally {
            setRefreshing(false);
        }
    };

    useEffect(() => {
        void loadData();
    }, [user]);

    const activeList = tab === "public" ? publicQuizzes : myQuizzes;

    const subjects = useMemo(() => {
        const set = new Set<string>();
        activeList.forEach(q => {
            if (q.subject?.trim()) set.add(q.subject.trim());
        });
        return [...set];
    }, [activeList]);

    const filtered = useMemo(() => {
        return activeList.filter(q => {
            const matchesSearch =
                !search.trim() ||
                q.title.toLowerCase().includes(search.toLowerCase()) ||
                (q.description || "").toLowerCase().includes(search.toLowerCase());
            const matchesSubject = !selectedSubject || q.subject?.trim() === selectedSubject;
            return matchesSearch && matchesSubject;
        });
    }, [activeList, search, selectedSubject]);

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }} edges={["top"]}>
            <ScrollView
                contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadData} />}
            >
                <ArcadeHeader
                    eyebrow={tr("KHÁM PHÁ TRI THỨC", "DISCOVER KNOWLEDGE")}
                    title={tr("Tất cả khóa học", "All Courses")}
                    subtitle={tr("Tìm kiếm, lọc theo môn học và luyện tập ngay.", "Search, filter by subject, and practice.")}
                    rightSlot={
                        <ArcadeButton
                            title={tr("Tạo Quiz", "Create")}
                            onPress={() => router.push("/builder")}
                            icon={<PlusCircle size={16} color={tokens.primaryForeground} />}
                        />
                    }
                />

                {/* Public vs Mine switcher */}
                <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
                    <ArcadeButton
                        title={`${tr("Cộng đồng", "Community")} (${publicQuizzes.length})`}
                        variant={tab === "public" ? "primary" : "outline"}
                        onPress={() => {
                            setTab("public");
                            setSelectedSubject(null);
                        }}
                        style={{ flex: 1 }}
                    />
                    <ArcadeButton
                        title={`${tr("Của tôi", "My Quizzes")} (${myQuizzes.length})`}
                        variant={tab === "mine" ? "primary" : "outline"}
                        onPress={() => {
                            setTab("mine");
                            setSelectedSubject(null);
                        }}
                        style={{ flex: 1 }}
                    />
                </View>

                {/* Search */}
                <View style={{ position: "relative", marginBottom: 12 }}>
                    <ArcadeInput
                        value={search}
                        onChangeText={setSearch}
                        placeholder={tr("Tìm kiếm bài quiz...", "Search quizzes...")}
                        style={{ paddingLeft: 40 }}
                    />
                    <Search size={18} color={tokens.mutedForeground} style={{ position: "absolute", left: 13, top: 14 }} />
                </View>

                {/* Subject Filter Pills */}
                {subjects.length > 0 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
                        <View style={{ flexDirection: "row", gap: 8 }}>
                            <Pressable
                                onPress={() => setSelectedSubject(null)}
                                style={{
                                    paddingHorizontal: 14,
                                    paddingVertical: 8,
                                    borderRadius: 999,
                                    borderWidth: 2,
                                    borderColor: tokens.border,
                                    backgroundColor: selectedSubject === null ? tokens.primary : tokens.card,
                                }}
                            >
                                <Text style={{ fontSize: 12, fontWeight: "800", color: selectedSubject === null ? tokens.primaryForeground : tokens.foreground }}>
                                    {tr("Tất cả", "All")}
                                </Text>
                            </Pressable>
                            {subjects.map(subj => (
                                <Pressable
                                    key={subj}
                                    onPress={() => setSelectedSubject(subj === selectedSubject ? null : subj)}
                                    style={{
                                        paddingHorizontal: 14,
                                        paddingVertical: 8,
                                        borderRadius: 999,
                                        borderWidth: 2,
                                        borderColor: tokens.border,
                                        backgroundColor: selectedSubject === subj ? tokens.primary : tokens.card,
                                    }}
                                >
                                    <Text style={{ fontSize: 12, fontWeight: "800", color: selectedSubject === subj ? tokens.primaryForeground : tokens.foreground }}>
                                        {subj}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>
                    </ScrollView>
                )}

                {/* Quiz Cards */}
                <View style={{ gap: 12 }}>
                    {filtered.length === 0 ? (
                        <ArcadeCard style={{ alignItems: "center", paddingVertical: 32 }}>
                            <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.mutedForeground }}>
                                {tr("Không có bài quiz phù hợp.", "No matching quizzes found.")}
                            </Text>
                        </ArcadeCard>
                    ) : (
                        filtered.map(quiz => (
                            <Pressable key={quiz.id} onPress={() => router.push(`/quiz/${quiz.id}`)}>
                                <ArcadeCard style={{ gap: 8 }}>
                                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                                        <ArcadeBadge label={quiz.subject || tr("Tổng hợp", "General")} />
                                        <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.mutedForeground }}>
                                            {quiz.authorName || "Anonymous"}
                                        </Text>
                                    </View>
                                    <Text style={{ fontSize: 16, fontWeight: "900", color: tokens.foreground }}>{quiz.title}</Text>
                                    {!!quiz.description && (
                                        <Text numberOfLines={2} style={{ fontSize: 13, color: tokens.mutedForeground }}>
                                            {quiz.description}
                                        </Text>
                                    )}
                                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                                            <BookOpen size={14} color={tokens.primary} />
                                            <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.primary }}>
                                                {quiz.questions?.length || 0} {tr("câu hỏi", "questions")}
                                            </Text>
                                        </View>
                                        <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.mutedForeground }}>
                                            {quiz.views || 0} {tr("lượt xem", "views")}
                                        </Text>
                                    </View>
                                </ArcadeCard>
                            </Pressable>
                        ))
                    )}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}
