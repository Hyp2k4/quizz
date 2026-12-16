import React, { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { BookOpen, Layers, Play, Trophy } from "lucide-react-native";
import { useApp } from "../../contexts/AppContext";
import { fetchQuizById, MobileQuiz } from "../../lib/quizService";
import { ArcadeBadge, ArcadeButton, ArcadeCard, ArcadeHeader } from "../../components/ArcadeUI";

export default function QuizDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { tokens, tr } = useApp();
    const router = useRouter();
    const [quiz, setQuiz] = useState<MobileQuiz | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!id) return;
        fetchQuizById(id)
            .then(setQuiz)
            .catch(console.error)
            .finally(() => setLoading(false));
    }, [id]);

    if (loading) {
        return (
            <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: tokens.background }}>
                <ActivityIndicator size="large" color={tokens.primary} />
            </View>
        );
    }

    if (!quiz) {
        return (
            <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 24, backgroundColor: tokens.background }}>
                <Text style={{ fontSize: 16, fontWeight: "800", color: tokens.foreground }}>
                    {tr("Không tìm thấy bài quiz.", "Quiz not found.")}
                </Text>
            </View>
        );
    }

    return (
        <ScrollView style={{ flex: 1, backgroundColor: tokens.background }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
            <ArcadeHeader
                eyebrow={quiz.subject || tr("Tổng hợp", "General")}
                title={quiz.title}
                subtitle={quiz.description || tr("Bài trắc nghiệm cộng đồng", "Community quiz")}
                rightSlot={<BookOpen size={28} color={tokens.primary} />}
            />

            <ArcadeCard style={{ marginBottom: 16, gap: 10 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <ArcadeBadge label={`${quiz.questions?.length || 0} ${tr("câu hỏi", "questions")}`} />
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.mutedForeground }}>
                        {tr("Tác giả", "Author")}: {quiz.authorName || "Anonymous"}
                    </Text>
                </View>

                <View style={{ gap: 10, marginTop: 6 }}>
                    <ArcadeButton
                        title={tr("Bắt đầu Luyện tập", "Start Practice")}
                        onPress={() => router.push(`/practice/${quiz.id}?mode=practice`)}
                        icon={<Play size={16} color={tokens.primaryForeground} />}
                    />
                    <ArcadeButton
                        title={tr("Thi thử (Bấm giờ)", "Mock Exam (Timed)")}
                        variant="secondary"
                        onPress={() => router.push(`/practice/${quiz.id}?mode=exam`)}
                        icon={<Trophy size={16} color={tokens.secondaryForeground} />}
                    />
                    <ArcadeButton
                        title={tr("Học Thẻ ghi nhớ (Flashcards)", "Study Flashcards")}
                        variant="outline"
                        onPress={() => router.push(`/flashcards/${quiz.id}`)}
                        icon={<Layers size={16} color={tokens.foreground} />}
                    />
                </View>
            </ArcadeCard>

            <Text style={{ fontSize: 16, fontWeight: "900", color: tokens.foreground, marginBottom: 10 }}>
                {tr("Xem trước câu hỏi", "Questions Preview")} ({quiz.questions?.length || 0})
            </Text>
            <View style={{ gap: 10 }}>
                {(quiz.questions || []).slice(0, 10).map((q, idx) => (
                    <ArcadeCard key={q.id || idx} style={{ gap: 6 }}>
                        <Text style={{ fontSize: 14, fontWeight: "800", color: tokens.foreground }}>
                            {idx + 1}. {q.text}
                        </Text>
                        <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                            {q.options?.length || 0} {tr("lựa chọn", "options")}
                        </Text>
                    </ArcadeCard>
                ))}
            </View>
        </ScrollView>
    );
}
