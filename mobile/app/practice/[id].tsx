import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CheckCircle2, Clock, XCircle } from "lucide-react-native";
import { useApp } from "../../contexts/AppContext";
import { fetchQuizById, MobileQuestion, MobileQuiz, saveQuizResult } from "../../lib/quizService";
import { ArcadeBadge, ArcadeButton, ArcadeCard } from "../../components/ArcadeUI";

export default function PracticeScreen() {
    const { id, mode } = useLocalSearchParams<{ id: string; mode?: string }>();
    const isExam = mode === "exam";
    const { tokens, tr, user, profile, guestName } = useApp();
    const router = useRouter();

    const [quiz, setQuiz] = useState<MobileQuiz | null>(null);
    const [loading, setLoading] = useState(true);
    const [currentIdx, setCurrentIdx] = useState(0);
    const [answers, setAnswers] = useState<Record<number, number>>({});
    const [submitted, setSubmitted] = useState(false);
    const [elapsedSec, setElapsedSec] = useState(0);

    useEffect(() => {
        if (!id) return;
        fetchQuizById(id)
            .then(setQuiz)
            .catch(console.error)
            .finally(() => setLoading(false));
    }, [id]);

    useEffect(() => {
        if (submitted || loading || !quiz) return;
        const timer = setInterval(() => setElapsedSec(s => s + 1), 1000);
        return () => clearInterval(timer);
    }, [submitted, loading, quiz]);

    if (loading) {
        return (
            <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: tokens.background }}>
                <ActivityIndicator size="large" color={tokens.primary} />
            </View>
        );
    }

    if (!quiz || !quiz.questions?.length) {
        return (
            <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 24, backgroundColor: tokens.background }}>
                <Text style={{ fontSize: 16, fontWeight: "800", color: tokens.foreground }}>
                    {tr("Bài quiz chưa có câu hỏi.", "This quiz has no questions.")}
                </Text>
            </View>
        );
    }

    const questions = quiz.questions;
    const currentQ = questions[currentIdx];
    const selectedOption = answers[currentIdx];

    const handleSubmit = async () => {
        let score = 0;
        const wrongQuestions: MobileQuestion[] = [];
        questions.forEach((q, idx) => {
            if (answers[idx] === q.correctAnswerIndex) score += 1;
            else wrongQuestions.push(q);
        });
        setSubmitted(true);
        try {
            await saveQuizResult({
                quizId: quiz.id,
                quizTitle: quiz.title,
                subject: quiz.subject || "General",
                userId: user?.uid,
                userName: profile?.displayName || guestName || "Guest",
                score,
                totalQuestions: questions.length,
                timeTakenMs: elapsedSec * 1000,
                wrongQuestions,
            });
        } catch (err) {
            console.error("Could not save quiz result:", err);
        }
    };

    if (submitted) {
        const score = questions.reduce((acc, q, idx) => acc + (answers[idx] === q.correctAnswerIndex ? 1 : 0), 0);
        const pct = Math.round((score / questions.length) * 100);
        return (
            <ScrollView style={{ flex: 1, backgroundColor: tokens.background }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
                <ArcadeCard style={{ alignItems: "center", gap: 10, marginBottom: 16, paddingVertical: 24 }}>
                    <ArcadeBadge label={isExam ? tr("KẾT QUẢ THI THỬ", "MOCK EXAM RESULT") : tr("KẾT QUẢ LUYỆN TẬP", "PRACTICE RESULT")} />
                    <Text style={{ fontSize: 42, fontWeight: "900", color: pct >= 70 ? "#10b981" : tokens.primary }}>
                        {score}/{questions.length} ({pct}%)
                    </Text>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.mutedForeground }}>
                        {tr("Thời gian", "Time")}: {Math.floor(elapsedSec / 60)}m {elapsedSec % 60}s
                    </Text>
                    <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }}>
                        <ArcadeButton
                            title={tr("Làm lại", "Retry")}
                            variant="outline"
                            onPress={() => {
                                setAnswers({});
                                setCurrentIdx(0);
                                setElapsedSec(0);
                                setSubmitted(false);
                            }}
                        />
                        <ArcadeButton title={tr("Quay lại", "Back")} onPress={() => router.back()} />
                    </View>
                </ArcadeCard>

                <Text style={{ fontSize: 16, fontWeight: "900", color: tokens.foreground, marginBottom: 10 }}>
                    {tr("Chi tiết đáp án", "Answer Breakdown")}
                </Text>
                <View style={{ gap: 10 }}>
                    {questions.map((q, idx) => {
                        const isRight = answers[idx] === q.correctAnswerIndex;
                        return (
                            <ArcadeCard key={q.id || idx} style={{ gap: 6 }}>
                                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                                    {isRight ? <CheckCircle2 size={18} color="#10b981" /> : <XCircle size={18} color="#ef4444" />}
                                    <Text style={{ flex: 1, fontSize: 14, fontWeight: "800", color: tokens.foreground }}>
                                        {idx + 1}. {q.text}
                                    </Text>
                                </View>
                                <Text style={{ fontSize: 12, fontWeight: "700", color: "#10b981" }}>
                                    {tr("Đáp án đúng", "Correct")}: {q.options[q.correctAnswerIndex ?? 0] || "—"}
                                </Text>
                                {!!q.explanation && (
                                    <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>{q.explanation}</Text>
                                )}
                            </ArcadeCard>
                        );
                    })}
                </View>
            </ScrollView>
        );
    }

    const progressPct = Math.round(((currentIdx + 1) / questions.length) * 100);

    return (
        <ScrollView style={{ flex: 1, backgroundColor: tokens.background }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
            {/* Top Progress & Timer */}
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <ArcadeBadge label={`${tr("Câu", "Question")} ${currentIdx + 1}/${questions.length}`} />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Clock size={15} color={tokens.mutedForeground} />
                    <Text style={{ fontSize: 13, fontWeight: "800", color: tokens.foreground }}>
                        {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, "0")}
                    </Text>
                </View>
            </View>

            <View style={{ height: 10, borderRadius: 999, borderWidth: 1.5, borderColor: tokens.border, backgroundColor: tokens.muted, overflow: "hidden", marginBottom: 16 }}>
                <View style={{ height: "100%", width: `${progressPct}%`, backgroundColor: tokens.primary }} />
            </View>

            {/* Question Card */}
            <ArcadeCard style={{ gap: 14, marginBottom: 16 }}>
                <Text style={{ fontSize: 18, fontWeight: "900", color: tokens.foreground, lineHeight: 26 }}>
                    {currentQ.text}
                </Text>

                <View style={{ gap: 10 }}>
                    {currentQ.options.map((opt, oIdx) => {
                        const chosen = selectedOption === oIdx;
                        const showFeedback = !isExam && selectedOption !== undefined;
                        const isCorrectOpt = oIdx === currentQ.correctAnswerIndex;
                        let borderColor = chosen ? tokens.primary : tokens.border;
                        let bgColor = chosen ? `${tokens.primary}18` : tokens.background;
                        if (showFeedback) {
                            if (isCorrectOpt) {
                                borderColor = "#10b981";
                                bgColor = "#10b98120";
                            } else if (chosen) {
                                borderColor = "#ef4444";
                                bgColor = "#ef444420";
                            }
                        }

                        return (
                            <Pressable
                                key={oIdx}
                                onPress={() => setAnswers(prev => ({ ...prev, [currentIdx]: oIdx }))}
                                style={{
                                    padding: 14,
                                    borderRadius: 14,
                                    borderWidth: 2,
                                    borderColor,
                                    backgroundColor: bgColor,
                                    flexDirection: "row",
                                    alignItems: "center",
                                    gap: 10,
                                }}
                            >
                                <Text style={{ fontWeight: "900", color: tokens.primary }}>
                                    {String.fromCharCode(65 + oIdx)}.
                                </Text>
                                <Text style={{ flex: 1, fontSize: 14, fontWeight: "700", color: tokens.foreground }}>
                                    {opt}
                                </Text>
                            </Pressable>
                        );
                    })}
                </View>

                {!isExam && selectedOption !== undefined && !!currentQ.explanation && (
                    <View style={{ padding: 12, borderRadius: 12, backgroundColor: tokens.muted }}>
                        <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.foreground }}>
                            {tr("Giải thích", "Explanation")}:
                        </Text>
                        <Text style={{ fontSize: 12, color: tokens.mutedForeground, marginTop: 2 }}>{currentQ.explanation}</Text>
                    </View>
                )}
            </ArcadeCard>

            {/* Navigation Buttons */}
            <View style={{ flexDirection: "row", gap: 10 }}>
                <ArcadeButton
                    title={tr("Câu trước", "Previous")}
                    variant="outline"
                    disabled={currentIdx === 0}
                    onPress={() => setCurrentIdx(i => Math.max(0, i - 1))}
                    style={{ flex: 1 }}
                />
                {currentIdx < questions.length - 1 ? (
                    <ArcadeButton
                        title={tr("Câu tiếp", "Next")}
                        onPress={() => setCurrentIdx(i => Math.min(questions.length - 1, i + 1))}
                        style={{ flex: 1 }}
                    />
                ) : (
                    <ArcadeButton
                        title={tr("Nộp bài", "Submit")}
                        variant="secondary"
                        onPress={() => void handleSubmit()}
                        style={{ flex: 1 }}
                    />
                )}
            </View>
        </ScrollView>
    );
}
