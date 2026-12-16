import React, { useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Plus, Save, Trash2 } from "lucide-react-native";
import { useApp } from "../contexts/AppContext";
import { createNewQuiz, MobileQuestion } from "../lib/quizService";
import { ArcadeButton, ArcadeCard, ArcadeHeader, ArcadeInput } from "../components/ArcadeUI";

export default function BuilderScreen() {
    const { tokens, tr, user, profile } = useApp();
    const router = useRouter();

    const [title, setTitle] = useState("");
    const [subject, setSubject] = useState("");
    const [description, setDescription] = useState("");
    const [visibility, setVisibility] = useState<"public" | "private">("public");
    const [accessCode, setAccessCode] = useState("");
    const [saving, setSaving] = useState(false);

    const [questions, setQuestions] = useState<MobileQuestion[]>([
        { id: "q1", text: "", options: ["", "", "", ""], correctAnswerIndex: 0, explanation: "" },
    ]);

    const addQuestion = () => {
        setQuestions(prev => [
            ...prev,
            { id: `q${Date.now()}`, text: "", options: ["", "", "", ""], correctAnswerIndex: 0, explanation: "" },
        ]);
    };

    const removeQuestion = (idx: number) => {
        if (questions.length <= 1) return;
        setQuestions(prev => prev.filter((_, i) => i !== idx));
    };

    const handleSave = async () => {
        if (!user) {
            Alert.alert(tr("Cần đăng nhập", "Sign in required"), tr("Vui lòng đăng nhập để tạo Quiz.", "Please sign in to create a quiz."));
            return;
        }
        if (!title.trim()) {
            Alert.alert(tr("Thiếu tiêu đề", "Missing title"), tr("Vui lòng nhập tên bài Quiz.", "Please enter a quiz title."));
            return;
        }
        const validQuestions = questions.filter(q => q.text.trim() && q.options.some(o => o.trim()));
        if (!validQuestions.length) {
            Alert.alert(tr("Thiếu câu hỏi", "Missing questions"), tr("Hãy nhập ít nhất 1 câu hỏi hoàn chỉnh.", "Add at least 1 complete question."));
            return;
        }

        setSaving(true);
        try {
            const quizId = await createNewQuiz({
                title: title.trim(),
                subject: subject.trim() || "Tổng hợp",
                description: description.trim(),
                visibility,
                accessCode: visibility === "private" ? accessCode.trim().toUpperCase() || undefined : undefined,
                userId: user.uid,
                authorName: profile?.displayName || user.email || "Creator",
                questions: validQuestions,
            });
            Alert.alert(tr("Thành công", "Published"), tr("Bài Quiz đã được lưu!", "Your quiz has been saved!"));
            router.replace(`/quiz/${quizId}`);
        } catch (err) {
            Alert.alert("Error", err instanceof Error ? err.message : "Failed to save quiz");
        } finally {
            setSaving(false);
        }
    };

    return (
        <ScrollView style={{ flex: 1, backgroundColor: tokens.background }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
            <ArcadeHeader
                eyebrow={tr("TRÌNH TẠO ĐỀ", "QUIZ BUILDER")}
                title={tr("Tạo bài Quiz mới", "Create New Quiz")}
                subtitle={tr("Soạn câu hỏi trắc nghiệm và chia sẻ ngay lên cộng đồng.", "Author multiple-choice questions and publish instantly.")}
            />

            <ArcadeCard style={{ gap: 10, marginBottom: 16 }}>
                <ArcadeInput value={title} onChangeText={setTitle} placeholder={tr("Tiêu đề bài Quiz...", "Quiz title...")} />
                <ArcadeInput value={subject} onChangeText={setSubject} placeholder={tr("Môn học (VD: Toán, Tiếng Anh)...", "Subject (e.g. Math, English)...")} />
                <ArcadeInput value={description} onChangeText={setDescription} placeholder={tr("Mô tả ngắn...", "Short description...")} />

                <View style={{ flexDirection: "row", gap: 8 }}>
                    <ArcadeButton
                        title={tr("Công khai", "Public")}
                        variant={visibility === "public" ? "primary" : "outline"}
                        onPress={() => setVisibility("public")}
                        style={{ flex: 1 }}
                    />
                    <ArcadeButton
                        title={tr("Riêng tư", "Private")}
                        variant={visibility === "private" ? "primary" : "outline"}
                        onPress={() => setVisibility("private")}
                        style={{ flex: 1 }}
                    />
                </View>

                {visibility === "private" && (
                    <ArcadeInput
                        value={accessCode}
                        onChangeText={t => setAccessCode(t.toUpperCase())}
                        placeholder={tr("Mã truy cập riêng (VD: QUIZ123)...", "Access code (e.g. QUIZ123)...")}
                    />
                )}
            </ArcadeCard>

            <View style={{ gap: 12, marginBottom: 16 }}>
                {questions.map((q, qIdx) => (
                    <ArcadeCard key={q.id} style={{ gap: 10 }}>
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                            <Text style={{ fontSize: 15, fontWeight: "900", color: tokens.foreground }}>
                                {tr("Câu hỏi", "Question")} {qIdx + 1}
                            </Text>
                            {questions.length > 1 && (
                                <Pressable onPress={() => removeQuestion(qIdx)}>
                                    <Trash2 size={18} color="#ef4444" />
                                </Pressable>
                            )}
                        </View>
                        <ArcadeInput
                            value={q.text}
                            onChangeText={text =>
                                setQuestions(prev => prev.map((item, idx) => (idx === qIdx ? { ...item, text } : item)))
                            }
                            placeholder={tr("Nội dung câu hỏi...", "Question prompt...")}
                        />
                        {q.options.map((opt, oIdx) => {
                            const isCorrect = q.correctAnswerIndex === oIdx;
                            return (
                                <View key={oIdx} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                                    <Pressable
                                        onPress={() =>
                                            setQuestions(prev =>
                                                prev.map((item, idx) => (idx === qIdx ? { ...item, correctAnswerIndex: oIdx } : item))
                                            )
                                        }
                                        style={{
                                            width: 30,
                                            height: 30,
                                            borderRadius: 15,
                                            borderWidth: 2,
                                            borderColor: isCorrect ? "#10b981" : tokens.border,
                                            backgroundColor: isCorrect ? "#10b981" : tokens.background,
                                            alignItems: "center",
                                            justifyContent: "center",
                                        }}
                                    >
                                        <Text style={{ fontSize: 12, fontWeight: "900", color: isCorrect ? "#ffffff" : tokens.foreground }}>
                                            {String.fromCharCode(65 + oIdx)}
                                        </Text>
                                    </Pressable>
                                    <ArcadeInput
                                        value={opt}
                                        onChangeText={val =>
                                            setQuestions(prev =>
                                                prev.map((item, idx) =>
                                                    idx === qIdx
                                                        ? { ...item, options: item.options.map((o, i) => (i === oIdx ? val : o)) }
                                                        : item
                                                )
                                            )
                                        }
                                        placeholder={`${tr("Đáp án", "Option")} ${String.fromCharCode(65 + oIdx)}`}
                                        style={{ flex: 1 }}
                                    />
                                </View>
                            );
                        })}
                    </ArcadeCard>
                ))}
            </View>

            <View style={{ gap: 10 }}>
                <ArcadeButton
                    title={tr("Thêm câu hỏi", "Add Question")}
                    variant="outline"
                    onPress={addQuestion}
                    icon={<Plus size={16} color={tokens.foreground} />}
                />
                <ArcadeButton
                    title={saving ? "..." : tr("Xuất bản Quiz", "Publish Quiz")}
                    onPress={() => void handleSave()}
                    disabled={saving}
                    icon={<Save size={16} color={tokens.primaryForeground} />}
                />
            </View>
        </ScrollView>
    );
}
