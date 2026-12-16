import React, { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { History } from "lucide-react-native";
import { useApp } from "../contexts/AppContext";
import { fetchUserResults, MobileQuestion } from "../lib/quizService";
import { ArcadeBadge, ArcadeCard, ArcadeHeader } from "../components/ArcadeUI";

export default function ReviewScreen() {
    const { tokens, tr, user } = useApp();
    const [wrongItems, setWrongItems] = useState<Array<MobileQuestion & { quizTitle?: string }>>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user) {
            setLoading(false);
            return;
        }
        fetchUserResults(user.uid)
            .then(results => {
                const collected: Array<MobileQuestion & { quizTitle?: string }> = [];
                results.forEach(r => {
                    (r.wrongQuestions || []).forEach(q => {
                        collected.push({ ...q, quizTitle: r.quizTitle });
                    });
                });
                setWrongItems(collected.slice(0, 30));
            })
            .catch(console.error)
            .finally(() => setLoading(false));
    }, [user]);

    return (
        <ScrollView style={{ flex: 1, backgroundColor: tokens.background }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
            <ArcadeHeader
                eyebrow={tr("ÔN TẬP TRỌNG TÂM", "TARGETED REVIEW")}
                title={tr("Câu hỏi đã làm sai", "Wrong Questions")}
                subtitle={tr("Xem lại các câu trả lời sai gần đây để ghi nhớ chắc hơn.", "Review your recent mistakes to master them.")}
                rightSlot={<History size={28} color={tokens.primary} />}
            />

            {loading ? (
                <ActivityIndicator size="large" color={tokens.primary} />
            ) : wrongItems.length === 0 ? (
                <ArcadeCard style={{ alignItems: "center", paddingVertical: 32 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.mutedForeground }}>
                        {tr("Chưa có câu hỏi sai nào được ghi nhận.", "No wrong questions recorded yet.")}
                    </Text>
                </ArcadeCard>
            ) : (
                <View style={{ gap: 12 }}>
                    {wrongItems.map((item, idx) => (
                        <ArcadeCard key={`${item.id}-${idx}`} style={{ gap: 8 }}>
                            {!!item.quizTitle && <ArcadeBadge label={item.quizTitle} />}
                            <Text style={{ fontSize: 15, fontWeight: "900", color: tokens.foreground }}>
                                {idx + 1}. {item.text}
                            </Text>
                            <Text style={{ fontSize: 13, fontWeight: "800", color: "#10b981" }}>
                                {tr("Đáp án đúng", "Correct Answer")}: {item.options?.[item.correctAnswerIndex ?? 0] || "—"}
                            </Text>
                            {!!item.explanation && (
                                <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>{item.explanation}</Text>
                            )}
                        </ArcadeCard>
                    ))}
                </View>
            )}
        </ScrollView>
    );
}
