import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { RotateCw, Shuffle } from "lucide-react-native";
import { useApp } from "../../contexts/AppContext";
import { fetchQuizById, MobileQuestion } from "../../lib/quizService";
import { ArcadeBadge, ArcadeButton, ArcadeCard } from "../../components/ArcadeUI";

export default function FlashcardsScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { tokens, tr } = useApp();
    const [cards, setCards] = useState<MobileQuestion[]>([]);
    const [loading, setLoading] = useState(true);
    const [index, setIndex] = useState(0);
    const [flipped, setFlipped] = useState(false);

    useEffect(() => {
        if (!id) return;
        fetchQuizById(id)
            .then(q => setCards(q?.questions || []))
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

    if (!cards.length) {
        return (
            <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 24, backgroundColor: tokens.background }}>
                <Text style={{ fontSize: 16, fontWeight: "800", color: tokens.foreground }}>
                    {tr("Chưa có thẻ ghi nhớ.", "No flashcards available.")}
                </Text>
            </View>
        );
    }

    const current = cards[index];
    const answerText = current.options[current.correctAnswerIndex ?? 0] || "—";

    const handleShuffle = () => {
        setCards(prev => [...prev].sort(() => Math.random() - 0.5));
        setIndex(0);
        setFlipped(false);
    };

    return (
        <View style={{ flex: 1, backgroundColor: tokens.background, padding: 16, justifyContent: "space-between" }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <ArcadeBadge label={`${index + 1} / ${cards.length}`} />
                <ArcadeButton
                    title={tr("Trộn thẻ", "Shuffle")}
                    variant="outline"
                    onPress={handleShuffle}
                    icon={<Shuffle size={15} color={tokens.foreground} />}
                />
            </View>

            <Pressable onPress={() => setFlipped(f => !f)} style={{ flex: 1, justifyContent: "center", paddingVertical: 20 }}>
                <ArcadeCard style={{ minHeight: 280, justifyContent: "center", alignItems: "center", gap: 14, padding: 24 }}>
                    <ArcadeBadge label={flipped ? tr("ĐÁP ÁN", "ANSWER") : tr("CÂU HỎI", "QUESTION")} />
                    <Text style={{ fontSize: 20, fontWeight: "900", textAlign: "center", color: tokens.foreground, lineHeight: 28 }}>
                        {flipped ? answerText : current.text}
                    </Text>
                    {flipped && !!current.explanation && (
                        <Text style={{ fontSize: 13, textAlign: "center", color: tokens.mutedForeground }}>
                            {current.explanation}
                        </Text>
                    )}
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}>
                        <RotateCw size={14} color={tokens.mutedForeground} />
                        <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.mutedForeground }}>
                            {tr("Chạm để lật thẻ", "Tap card to flip")}
                        </Text>
                    </View>
                </ArcadeCard>
            </Pressable>

            <View style={{ flexDirection: "row", gap: 10, paddingBottom: 16 }}>
                <ArcadeButton
                    title={tr("Thẻ trước", "Previous")}
                    variant="outline"
                    disabled={index === 0}
                    onPress={() => {
                        setIndex(i => Math.max(0, i - 1));
                        setFlipped(false);
                    }}
                    style={{ flex: 1 }}
                />
                <ArcadeButton
                    title={tr("Thẻ tiếp", "Next")}
                    disabled={index === cards.length - 1}
                    onPress={() => {
                        setIndex(i => Math.min(cards.length - 1, i + 1));
                        setFlipped(false);
                    }}
                    style={{ flex: 1 }}
                />
            </View>
        </View>
    );
}
