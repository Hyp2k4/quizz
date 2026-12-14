"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { useState, useEffect, useRef } from "react";
import { Plus, Save, Upload, FileUp, ArrowLeft, ClipboardList, Sparkles, Trash2, Eraser, Zap, X, Search, BookOpen, RotateCcw } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Button } from "@/components/ui/Button";
import { AnswerVerificationResult, Question, QuestionCard } from "@/components/quiz/QuestionCard";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Card, CardContent } from "@/components/ui/Card";
import * as mammoth from "mammoth";
import { useLanguage } from "@/contexts/LanguageContext";
import { uploadImageToCloudinary } from "@/services/cloudinaryService";
import {
    saveQuizToFirestore,
    getQuizById,
    updateQuiz,
    QuizData,
    createNotification,
    updateQuizPresence,
    subscribeToQuizPresence,
    removeQuizPresence,
    UserPresence
} from "@/services/quizService";
import { useAuth } from "@/contexts/AuthContext";
import { auth, storage } from "@/lib/firebase";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { toast } from "sonner";
import { useSearchParams, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { balancedShuffleOptions, normalizeQuestionNumber } from "@/utils/questionShuffle";

type DraftQuestion = Partial<Question> & {
    pendingAnswerIndex?: number;
    optionStyle?: "letter" | "number";
};

/** A → 0 … D → 3, hoặc số 1–4 → chỉ số lựa chọn. */
function answerTokenToIndex(token: string): number {
    const t = token.trim().toUpperCase();
    if (/^[A-D]$/.test(t)) return t.charCodeAt(0) - 65;
    if (/^[1-4]$/.test(t)) return parseInt(t, 10) - 1;
    return -1;
}

/** Bỏ nhãn A. / B) / [C] đứng đầu nội dung lựa chọn 1–4. */
function stripLeadingLetterLabel(raw: string): string {
    const stripped = raw.replace(
        /^((?:\s|<\/?(?:u|ins|b|strong|mark)\b[^>]*>|\*|[\(\[])*)[a-dA-D][\.\:\/\-\)\]\*]{1,3}\s*/i,
        "$1"
    ).trim();
    return stripped || raw.trim();
}

type AnswerAssignment = { qIdx: number; letterIndex: number; content: string };
type AnswerCheckInput = {
    id: string;
    question: string;
    questionType: Question["type"];
    options: string[];
    proposedAnswers: string[];
};
type AnswerCheckApiResponse = {
    error?: string;
    details?: string;
    status?: number;
    results?: Array<AnswerVerificationResult & { id: string }>;
};

const MAX_GEMINI_RETRIES = 3;
const transientGeminiStatuses = new Set([429, 500, 502, 503, 504]);

function retryDelayMs(retryAfter: string | null, attempt: number): number {
    if (retryAfter) {
        const seconds = Number(retryAfter);
        const retryAt = Date.parse(retryAfter);
        const suggestedDelay = Number.isFinite(seconds)
            ? seconds * 1000
            : retryAt - Date.now();
        if (Number.isFinite(suggestedDelay) && suggestedDelay > 0) {
            return Math.min(10_000, Math.max(500, suggestedDelay));
        }
    }
    return Math.min(8_000, 1000 * (2 ** attempt) + Math.floor(Math.random() * 250));
}

function answerKeyPlainText(raw: string): string {
    return raw
        .replace(/<\/tr>/gi, "\n")
        .replace(/<\/t[dh]>/gi, "\t")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/p>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/[ \t]+\n/g, "\n");
}

/** Tách bảng đáp án: 1A, 1.A, "Câu 1  A", hoặc nội dung đáp án theo số câu. */
function parseAnswerKey(raw: string): AnswerAssignment[] {
    const lines = answerKeyPlainText(raw).split(/\n/).map(l => l.trim()).filter(Boolean);
    const numbered: AnswerAssignment[] = [];
    const sequentialLetters: number[] = [];
    let sawNumbered = false;
    const pairSource = "(?:(?:câu|question|q)\\s*)?(\\d+)\\s*[\\.\\:\\\\)\\-]?\\s*(?:(?:đáp án|answer|ans|đa)\\s*[:\\-]?\\s*)?([a-dA-D])\\b";

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].replace(/^(?:bảng\s+)?(?:đáp án|answer key|answers|key)\s*[:\-]?\s*/i, "").trim();
        if (!line) continue;

        const pairs = [...line.matchAll(new RegExp(pairSource, "gi"))];
        if (pairs.length > 0) {
            const leftover = line
                .replace(new RegExp(pairSource, "gi"), " ")
                .replace(/[\s,;|./\\\-–—:]+/g, " ")
                .trim();
            const pure = leftover.length === 0 || (pairs.length >= 2 && leftover.length < 8);
            sawNumbered = true;
            if (pure) {
                for (const p of pairs) {
                    numbered.push({
                        qIdx: parseInt(p[1], 10) - 1,
                        letterIndex: answerTokenToIndex(p[2]),
                        content: ""
                    });
                }
            } else if (pairs.length === 1) {
                numbered.push({
                    qIdx: parseInt(pairs[0][1], 10) - 1,
                    letterIndex: answerTokenToIndex(pairs[0][2]),
                    content: leftover
                });
            }
            continue;
        }

        const contentLine = line.match(/^(?:(?:câu|question|q)\s*)?(\d+)\s*[\.\:\)\-]\s+(.+)$/i);
        if (contentLine) {
            sawNumbered = true;
            const body = contentLine[2].trim();
            const choiceNo = body.match(/^([1-4])$/);
            const embedded = body.match(/^([a-dA-D])[\.\:\-\)\s]+(.*)$/i);
            numbered.push({
                qIdx: parseInt(contentLine[1], 10) - 1,
                letterIndex: choiceNo
                    ? answerTokenToIndex(choiceNo[1])
                    : embedded
                        ? answerTokenToIndex(embedded[1])
                        : -1,
                content: choiceNo ? "" : embedded ? embedded[2].trim() : body
            });
            continue;
        }

        if (/^[a-dA-D]$/i.test(line)) {
            const prev = lines[i - 1]?.replace(/^(?:bảng\s+)?(?:đáp án|answer key|answers|key)\s*[:\-]?\s*/i, "").trim() ?? "";
            const prevNo = prev.match(/^(?:(?:câu|question|q)\s*)?(\d+)$/i);
            if (prevNo) {
                sawNumbered = true;
                numbered.push({
                    qIdx: parseInt(prevNo[1], 10) - 1,
                    letterIndex: answerTokenToIndex(line),
                    content: ""
                });
            } else {
                sequentialLetters.push(answerTokenToIndex(line));
            }
        }
    }

    if (!sawNumbered && sequentialLetters.length > 0) {
        return sequentialLetters.map((letterIndex, qIdx) => ({ qIdx, letterIndex, content: "" }));
    }
    return numbered;
}

function bestOptionIndex(options: string[], content: string): number {
    const normalize = (str: string) => str
        .toLowerCase()
        .replace(/<[^>]+>/g, " ")
        .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "")
        .replace(/\s+/g, " ")
        .trim();
    const normalizedKey = normalize(stripLeadingLetterLabel(content));
    if (!normalizedKey) return -1;

    let best = -1;
    let maxSimilarity = 0;
    options.forEach((opt, optIdx) => {
        const normalizedOpt = normalize(stripLeadingLetterLabel(opt));
        if (!normalizedOpt) return;
        let similarity = 0;
        if (normalizedOpt === normalizedKey) similarity = 1;
        else if (normalizedKey.includes(normalizedOpt) || normalizedOpt.includes(normalizedKey)) {
            similarity = Math.min(normalizedOpt.length, normalizedKey.length) / Math.max(normalizedOpt.length, normalizedKey.length);
        }
        if (similarity > maxSimilarity) {
            maxSimilarity = similarity;
            best = optIdx;
        }
    });
    return maxSimilarity > 0.6 ? best : -1;
}

function applyAnswerKeyText(questions: Question[], raw: string): { next: Question[]; count: number } {
    const next = questions.map(q => ({ ...q, options: [...q.options], correctAnswer: [...q.correctAnswer] }));
    const seen = new Set<number>();

    for (const assignment of parseAnswerKey(raw)) {
        const target = next[assignment.qIdx];
        if (!target) continue;

        let slot = assignment.content ? bestOptionIndex(target.options, assignment.content) : -1;
        if (slot < 0) slot = assignment.letterIndex;
        const opt = slot >= 0 ? target.options[slot] : "";
        if (!opt) continue;

        target.correctAnswer = [opt];
        seen.add(assignment.qIdx);
    }

    return { next, count: seen.size };
}

function stripAnswerMarker(raw: string): { text: string; answerIndex?: number } {
    const re = /(?:Đáp án(?:\s+đúng)?|Answer|Ans|ĐA)\s*[:：\-]\s*([a-dA-D1-4])\b/i;
    const m = raw.match(re);
    if (!m || m.index == null) return { text: raw };
    const after = raw.slice(m.index + m[0].length).replace(/<[^>]+>/g, "").trim();
    if (after.length > 12) return { text: raw };
    const text = `${raw.slice(0, m.index)} ${raw.slice(m.index + m[0].length)}`.replace(/\s+/g, " ").trim();
    const answerIndex = answerTokenToIndex(m[1]);
    return answerIndex >= 0 ? { text, answerIndex } : { text: raw };
}

function escapeImportedText(text: string): string {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function normalizeAnswerCheckText(value: string): string {
    return value.normalize("NFKC").replace(/\s+/g, " ").trim().toLocaleLowerCase();
}

export default function QuizBuilder() {
    const { t, language } = useLanguage();
    const { user, login } = useAuth();
    const searchParams = useSearchParams();
    const router = useRouter();
    const editId = searchParams.get("edit");

    const [questions, setQuestions] = useState<Question[]>([
        {
            id: "1",
            text: "",
            type: "single",
            options: ["", "", "", ""],
            correctAnswer: [],
            hint: "",
            explanation: "",
        },
    ]);

    const [title, setTitle] = useState(t.builder.untitled);
    const [description, setDescription] = useState("");
    const [subject, setSubject] = useState("");
    const [chapter, setChapter] = useState<number | "">("");
    const [chapterName, setChapterName] = useState("");
    const [shuffleOptions, setShuffleOptions] = useState(false);
    const [imageUrl, setImageUrl] = useState("");
    const [isImporting, setIsImporting] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isLoading, setIsLoading] = useState(!!editId);
    const [quickPaste, setQuickPaste] = useState("");
    const [showQuickPaste, setShowQuickPaste] = useState(false);
    const [showDeleteAllDialog, setShowDeleteAllDialog] = useState(false);
    const [showRangeDeleteInput, setShowRangeDeleteInput] = useState(false);
    const [deleteRangeText, setDeleteRangeText] = useState("");
    const [showAnswerKeyPaste, setShowAnswerKeyPaste] = useState(false);
    const [answerKeyPaste, setAnswerKeyPaste] = useState("");
    const [originalQuiz, setOriginalQuiz] = useState<QuizData | null>(null);
    const [presences, setPresences] = useState<UserPresence[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [showResetFormatInput, setShowResetFormatInput] = useState(false);
    const [resetFormatRangeText, setResetFormatRangeText] = useState("");
    const [answerChecks, setAnswerChecks] = useState<Record<string, AnswerVerificationResult>>({});
    const [isCheckingAnswers, setIsCheckingAnswers] = useState(false);
    const [answerCheckProgress, setAnswerCheckProgress] = useState<{ completed: number; total: number } | null>(null);
    const questionsRef = useRef(questions);

    useEffect(() => {
        questionsRef.current = questions;
    }, [questions]);

    // Load quiz for editing
    useEffect(() => {
        if (editId) {
            getQuizById(editId).then(data => {
                if (data) {
                    setAnswerChecks({});
                    setOriginalQuiz(data);
                    setTitle(data.title);
                    setDescription(data.description);
                    setSubject(data.subject || "");
                    setChapter(data.chapter !== undefined && data.chapter !== null ? data.chapter : "");
                    setChapterName(data.chapterName || "");
                    setShuffleOptions(data.shuffleOptions ?? true);
                    setImageUrl(data.imageUrl || "");
                    setQuestions(data.questions.map(q =>
                        q.type === "single" || q.type === "mixed"
                            ? (() => {
                                const options = [...q.options];
                                while (options.length < 4) options.push("");
                                return {
                                    ...q,
                                    options,
                                    correctAnswer: q.correctAnswer.length > 0 ? [q.correctAnswer[0]] : [],
                                };
                            })()
                            : q
                    ));
                    
                    // Scroll to specific question if requested
                    const targetQId = searchParams.get("questionId");
                    if (targetQId) {
                        setTimeout(() => {
                            const el = document.getElementById(`question-${targetQId}`);
                            el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            // Highlight the question briefly
                            el?.classList.add('ring-2', 'ring-sky-500', 'ring-offset-8', 'rounded-3xl');
                            setTimeout(() => {
                                el?.classList.remove('ring-2', 'ring-sky-500', 'ring-offset-8');
                            }, 3000);
                        }, 500);
                    }
                }
                setIsLoading(false);
            }).catch(() => setIsLoading(false));

            // Presence management
            const unsubscribe = subscribeToQuizPresence(editId, (data) => {
                const now = Date.now();
                setPresences(data.filter(p => {
                    if (p.userId === user?.uid) return false;
                    // Filter stale presence (older than 1 minute)
                    const lastActive = p.lastActive?.toMillis?.() || p.lastActive;
                    return (now - lastActive) < 60000;
                }));
            });

            return () => {
                unsubscribe();
                if (user) removeQuizPresence(editId, user.uid);
            };
        }
    }, [editId, user]);

    const handleFocusQuestion = async (questionId: string | null) => {
        if (editId && user) {
            await updateQuizPresence(editId, user.uid, user.displayName || user.email || "Anonymous", questionId);
        }
    };

    const addQuestion = () => {
        const newQuestion: Question = {
            id: Math.random().toString(36).substr(2, 9),
            text: "",
            type: "single",
            options: ["", "", "", ""],
            correctAnswer: [],
            hint: "",
            explanation: "",
        };
        setQuestions([...questions, newQuestion]);
    };

    const updateQuestion = (id: string, updates: Partial<Question>) => {
        const normalizedUpdates = updates.text !== undefined
            ? { ...updates, text: normalizeQuestionNumber(updates.text) }
            : updates;
        setQuestions(
            questions.map((q) => (q.id === id ? { ...q, ...normalizedUpdates } : q))
        );
        setAnswerChecks(current => {
            if (!current[id]) return current;
            const next = { ...current };
            delete next[id];
            return next;
        });
    };

    const ensureChoiceOptions = (question: Question): Question => {
        if (question.type !== "single" && question.type !== "mixed") return question;
        const options = [...question.options];
        while (options.length < 4) options.push("");
        const correctAnswer = question.correctAnswer.length > 0
            ? [question.correctAnswer[0]]
            : [];
        return { ...question, options, correctAnswer };
    };

    const deleteQuestion = (id: string) => {
        if (questions.length === 1) return;
        setQuestions(questions.filter((q) => q.id !== id));
        setAnswerChecks(current => {
            if (!current[id]) return current;
            const next = { ...current };
            delete next[id];
            return next;
        });
    };

    const duplicateQuestion = (id: string) => {
        const questionToCopy = questions.find(q => q.id === id);
        if (!questionToCopy) return;

        const newQuestion: Question = {
            ...questionToCopy,
            id: Math.random().toString(36).substr(2, 9),
        };

        const index = questions.findIndex(q => q.id === id);
        const newQuestions = [...questions];
        newQuestions.splice(index + 1, 0, newQuestion);
        setQuestions(newQuestions);
        toast.info("Đã nhân bản câu hỏi!");
    };

    const deleteAllQuestions = () => {
        setAnswerChecks({});
        setQuestions([{
            id: "1",
            text: "",
            type: "single",
            options: ["", "", "", ""],
            correctAnswer: [],
            hint: "",
            explanation: "",
        }]);
        toast.success("Đã xóa tất cả câu hỏi");
    };

    const deleteByRange = () => {
        if (!deleteRangeText.trim()) return;

        // Phân tích: "1-3, 5, 8" -> [1, 2, 3, 5, 8]
        const indicesToDelete = new Set<number>();
        const parts = deleteRangeText.split(",");

        parts.forEach(part => {
            const rangeMatch = part.match(/(\d+)\s*-\s*(\d+)/);
            if (rangeMatch) {
                const start = parseInt(rangeMatch[1]);
                const end = parseInt(rangeMatch[2]);
                for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
                    indicesToDelete.add(i - 1); // 0-indexed
                }
            } else {
                const num = parseInt(part.trim());
                if (!isNaN(num)) indicesToDelete.add(num - 1);
            }
        });

        const newQuestions = questions.filter((_, idx) => !indicesToDelete.has(idx));

        if (newQuestions.length === 0) {
            deleteAllQuestions();
        } else {
            setQuestions(newQuestions);
            toast.success(`Đã xóa ${indicesToDelete.size} câu hỏi theo yêu cầu`);
        }

        setDeleteRangeText("");
        setShowRangeDeleteInput(false);
    };

    // Hàm xóa toàn bộ HTML tags, chỉ giữ plain text
    const stripHtml = (html: string) => {
        if (typeof document === 'undefined') return html.replace(/<[^>]*>/g, '');
        const tmp = document.createElement('div');
        tmp.innerHTML = html;
        return tmp.textContent || tmp.innerText || '';
    };

    const getAnswerCheckInput = (question: Question): AnswerCheckInput | null => {
        const text = stripHtml(question.text).trim();
        const proposedAnswers = question.correctAnswer.map(answer => stripHtml(answer).trim()).filter(Boolean);
        if (!text || proposedAnswers.length === 0) return null;

        if (question.type === "open") {
            return proposedAnswers.length === 1
                ? { id: question.id, question: text, questionType: question.type, options: [], proposedAnswers }
                : null;
        }

        const options = question.options.map(option => stripHtml(option).trim()).filter(Boolean);
        if (options.length < 2 || options.length > 12) return null;
        if (question.type !== "multiple" && proposedAnswers.length !== 1) return null;
        const normalizedOptions = new Set(options.map(normalizeAnswerCheckText));
        if (proposedAnswers.some(answer => !normalizedOptions.has(normalizeAnswerCheckText(answer)))) {
            return null;
        }

        return { id: question.id, question: text, questionType: question.type, options, proposedAnswers };
    };

    const answerCheckInputs = questions
        .map(getAnswerCheckInput)
        .filter((input): input is AnswerCheckInput => input !== null);

    const handleCheckAllAnswers = async () => {
        if (isCheckingAnswers) return;
        const currentUser = auth.currentUser;
        if (!user || !currentUser) {
            toast.error(t.builder.alerts.loginReq);
            login();
            return;
        }
        if (answerCheckInputs.length === 0) {
            toast.warning(translateUI(language, "Chưa có câu hỏi nào đủ nội dung và đáp án để kiểm tra.", "No questions have enough content and answers to check."));
            return;
        }

        const questionsToCheck = answerCheckInputs.filter(input => !answerChecks[input.id]);
        const alreadyChecked = answerCheckInputs.length - questionsToCheck.length;
        if (questionsToCheck.length === 0) {
            toast.success(translateUI(language, "Tất cả câu hỏi đủ thông tin đã có kết quả. Hãy chỉnh sửa câu hỏi để kiểm tra lại.", "All complete questions already have results. Edit a question to check it again."));
            return;
        }

        setIsCheckingAnswers(true);
        setAnswerCheckProgress({ completed: alreadyChecked, total: answerCheckInputs.length });
        const toastId = toast.loading(translateUI(language, "Đang kiểm tra đáp án...", "Checking answers..."));
        let completed = alreadyChecked;

        try {
            const idToken = await currentUser.getIdToken();
            for (let offset = 0; offset < questionsToCheck.length; offset += 10) {
                const batch = questionsToCheck.slice(offset, offset + 10);
                let response: Response | undefined;
                let data: AnswerCheckApiResponse | null = null;
                for (let retry = 0; retry <= MAX_GEMINI_RETRIES; retry++) {
                    response = await fetch("/api/verify-answers", {
                        method: "POST",
                        headers: {
                            Authorization: `Bearer ${idToken}`,
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({ questions: batch, language })
                    });
                    data = await response.json().catch(() => null) as AnswerCheckApiResponse | null;

                    const upstreamStatus = data?.error === "GEMINI_UPSTREAM_ERROR"
                        ? data.status
                        : response.status;
                    const transientUpstreamError = data?.error === "GEMINI_UPSTREAM_ERROR"
                        && transientGeminiStatuses.has(upstreamStatus || 0);
                    const transientGatewayError = !data && transientGeminiStatuses.has(response.status);
                    if (
                        response.ok
                        || (!transientUpstreamError && !transientGatewayError)
                        || retry === MAX_GEMINI_RETRIES
                    ) {
                        break;
                    }

                    toast.loading(
                        translateUI(language, "Gemini đang bận; đang thử lại ({__AI_UI_0__}/{__AI_UI_1__})...", "Gemini is busy; retrying ({__AI_UI_0__}/{__AI_UI_1__})...", [(retry + 1), (MAX_GEMINI_RETRIES)], [(retry + 1), (MAX_GEMINI_RETRIES)]),
                        { id: toastId }
                    );
                    const retryAfter = response.headers.get("Retry-After");
                    await new Promise(resolve =>
                        setTimeout(resolve, retryDelayMs(retryAfter, retry))
                    );
                }

                if (!response) {
                    throw new Error(translateUI(language, "Không nhận được phản hồi từ máy chủ.", "No response from the server."));
                }
                if (!response.ok) {
                    console.error("AI answer-check request failed:", response.status, data?.error, data?.details);
                    const upstreamStatus = data?.status || response.status;
                    const isTransientGeminiError = data?.error === "GEMINI_UPSTREAM_ERROR"
                        && transientGeminiStatuses.has(upstreamStatus);
                    const message = isTransientGeminiError
                        ? `${translateUI(language, "Gemini đang quá tải tạm thời", "Gemini is temporarily busy")} (HTTP ${upstreamStatus}). ${translateUI(language, "Đã tự thử lại {__AI_UI_0__} lần.", "Retried automatically {__AI_UI_0__} times.", [(MAX_GEMINI_RETRIES)], [(MAX_GEMINI_RETRIES)])}${data?.details ? ` ${data.details}` : ""}`
                        : data?.error === "MISSING_GEMINI_API_KEY"
                        ? (translateUI(language, "AI chưa được cấu hình trên máy chủ. Hãy thêm GEMINI_API_KEY vào Vercel rồi triển khai lại.", "AI is not configured. Add GEMINI_API_KEY to Vercel and redeploy."))
                        : data?.error === "AUTH_REQUIRED"
                            ? (translateUI(language, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", "Your session expired. Please sign in again."))
                            : data?.error === "AUTH_VALIDATION_FAILED"
                                ? (translateUI(language, "Máy chủ không xác thực được phiên đăng nhập. Hãy thử lại sau.", "The server could not validate your session. Please try again later."))
                                : data?.error === "INVALID_ANSWER_REQUEST"
                                    ? (translateUI(language, "Một hoặc nhiều câu hỏi thiếu dữ liệu hợp lệ để kiểm tra.", "One or more questions contain invalid data."))
                                    : data?.error === "GEMINI_UPSTREAM_ERROR"
                                        ? `${translateUI(language, "Gemini từ chối yêu cầu", "Gemini rejected the request")} (HTTP ${data.status || response.status})${data.details ? `: ${data.details}` : "."}`
                                        : data?.error === "AI_INVALID_RESPONSE"
                                            ? (translateUI(language, "Gemini trả về kết quả không hợp lệ. Hãy thử lại hoặc kiểm tra từng lô câu hỏi nhỏ hơn.", "Gemini returned an invalid response. Try again or check smaller batches."))
                                            : `${translateUI(language, "Không thể kiểm tra đáp án bằng AI", "Could not check answers with AI")} (HTTP ${response.status}${data?.error ? `: ${data.error}` : ""}).`;
                    throw new Error(message);
                }

                if (!Array.isArray(data?.results) || data.results.length !== batch.length) {
                    throw new Error(translateUI(language, "AI trả về kết quả không hợp lệ.", "AI returned an invalid response."));
                }

                const expectedIds = new Set(batch.map(item => item.id));
                const batchResults: Record<string, AnswerVerificationResult> = {};
                for (const result of data.results) {
                    if (
                        !expectedIds.has(result.id)
                        || typeof result.isCorrect !== "boolean"
                        || !Array.isArray(result.correctAnswers)
                        || !result.correctAnswers.every(answer => typeof answer === "string")
                        || typeof result.feedback !== "string"
                        || batchResults[result.id]
                    ) {
                        throw new Error(translateUI(language, "AI trả về kết quả không hợp lệ.", "AI returned an invalid response."));
                    }

                    const latestQuestion = questionsRef.current.find(question => question.id === result.id);
                    const latestInput = latestQuestion ? getAnswerCheckInput(latestQuestion) : null;
                    const checkedInput = batch.find(item => item.id === result.id);
                    if (latestInput && checkedInput && JSON.stringify(latestInput) === JSON.stringify(checkedInput)) {
                        batchResults[result.id] = {
                            isCorrect: result.isCorrect,
                            correctAnswers: result.correctAnswers,
                            feedback: result.feedback
                        };
                    }
                }

                setAnswerChecks(current => ({ ...current, ...batchResults }));
                completed += Object.keys(batchResults).length;
                setAnswerCheckProgress({ completed, total: answerCheckInputs.length });
            }

            const skipped = questions.length - answerCheckInputs.length;
            const checkedNow = completed - alreadyChecked;
            const summary = translateUI(language, "{__AI_UI_0__}{__AI_UI_1__}.", "{__AI_UI_0__}{__AI_UI_1__}.", [(alreadyChecked > 0 ? `Đã kiểm tra thêm ${checkedNow} câu; tổng cộng ${completed} câu` : `Đã kiểm tra ${completed} câu`), (skipped > 0 ? `; bỏ qua ${skipped} câu chưa đủ thông tin` : "")], [(alreadyChecked > 0 ? `Checked ${checkedNow} more; ${completed} questions now have results` : `Checked ${completed} question${completed === 1 ? "" : "s"}`), (skipped > 0 ? `; skipped ${skipped} incomplete question${skipped === 1 ? "" : "s"}` : "")]);
            toast.success(summary, { id: toastId });
        } catch (error) {
            if (!(error instanceof Error) || error.name !== "Error") {
                console.error("Could not check all quiz answers:", error);
            }
            const message = error instanceof Error
                ? error.message
                : (translateUI(language, "Đã xảy ra lỗi khi kiểm tra đáp án.", "An error occurred while checking answers."));
            const checkedNow = completed - alreadyChecked;
            const partialProgress = alreadyChecked > 0
                ? (translateUI(language, "Đã có kết quả cho {__AI_UI_0__} câu và kiểm tra thêm {__AI_UI_1__} câu trước khi xảy ra lỗi.", "{__AI_UI_0__} questions already had results; checked {__AI_UI_1__} more before the error.", [(alreadyChecked), (checkedNow)], [(alreadyChecked), (checkedNow)]))
                : (translateUI(language, "Đã kiểm tra {__AI_UI_0__} câu trước khi xảy ra lỗi.", "Checked {__AI_UI_0__} questions before the error.", [(checkedNow)], [(checkedNow)]));
            toast.error(completed > 0
                ? `${message} ${partialProgress}`
                : message, { id: toastId });
        } finally {
            setIsCheckingAnswers(false);
            setAnswerCheckProgress(null);
        }
    };

    const handleApplyAIAnswer = (questionId: string, result: AnswerVerificationResult) => {
        const question = questions.find(item => item.id === questionId);
        if (!question) return;

        if (question.type === "open") {
            const suggestedAnswer = result.correctAnswers[0]?.trim();
            if (!suggestedAnswer) {
                toast.error(translateUI(language, "AI chưa đưa ra đáp án có thể áp dụng.", "AI did not provide an answer that can be applied."));
                return;
            }
            updateQuestion(questionId, { correctAnswer: [suggestedAnswer] });
            return;
        }

        const suggestedAnswers = result.correctAnswers.map(answer =>
            question.options.find(option => normalizeAnswerCheckText(stripHtml(option)) === normalizeAnswerCheckText(answer))
        ).filter((answer): answer is string => Boolean(answer));
        if (suggestedAnswers.length === 0 || (question.type !== "multiple" && suggestedAnswers.length !== 1)) {
            toast.error(translateUI(language, "Đáp án AI gợi ý không khớp với lựa chọn hiện có.", "The AI answer does not match the available options."));
            return;
        }
        updateQuestion(questionId, { correctAnswer: suggestedAnswers });
    };

    const resetFormatForQuestion = (q: Question): Question => ({
        ...q,
        text: stripHtml(q.text),
        options: q.options.map(stripHtml),
        correctAnswer: q.correctAnswer.map(stripHtml),
    });

    const resetAllFormat = () => {
        setQuestions(qs => qs.map(resetFormatForQuestion));
        toast.success('Đã reset toàn bộ định dạng chữ!');
        setShowResetFormatInput(false);
    };

    const resetFormatByRange = () => {
        if (!resetFormatRangeText.trim()) return;
        const indices = new Set<number>();
        resetFormatRangeText.split(',').forEach(part => {
            const rangeMatch = part.match(/(\d+)\s*-\s*(\d+)/);
            if (rangeMatch) {
                const start = parseInt(rangeMatch[1]);
                const end = parseInt(rangeMatch[2]);
                for (let i = Math.min(start, end); i <= Math.max(start, end); i++) indices.add(i - 1);
            } else {
                const num = parseInt(part.trim());
                if (!isNaN(num)) indices.add(num - 1);
            }
        });
        setQuestions(qs => qs.map((q, idx) => indices.has(idx) ? resetFormatForQuestion(q) : q));
        toast.success(`Đã reset định dạng ${indices.size} câu hỏi!`);
        setResetFormatRangeText('');
        setShowResetFormatInput(false);
    };

    const handleApplyAnswerKey = () => {
        if (!answerKeyPaste.trim()) return;

        const newQuestions = [...questions];
        let count = 0;

        // Hàm làm sạch chuỗi để so sánh: xóa dấu câu, khoảng trắng thừa, chuyển về chữ thường
        const normalize = (str: string) => {
            return str
                .toLowerCase()
                .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "")
                .replace(/\s+/g, " ")
                .trim();
        };

        const lines = answerKeyPaste.split('\n').map(l => l.trim()).filter(l => l !== "");

        const applyLetterSlot = (targetQ: Question, letterIndex: number) => {
            const opt = targetQ.options[letterIndex];
            if (!opt) return false;
            targetQ.correctAnswer = [opt];
            return true;
        };

        lines.forEach((line, index) => {
            // 1A / 1.A / 1: B / 1) C. nội dung → bỏ nhãn A–D, gán vào lựa chọn 1–4
            const numberedLetter = line.match(/^(\d+)\s*[\.\:\-\)]?\s*([a-dA-D1-4])\b[\.\:\-\)\s]*(.*)$/i);
            const rawLabelMatch = line.match(/^([a-dA-D])[\.\:\-\)\s]*(.*)/i);
            const numberedContent = line.match(/^(\d+)[\.\:\-\)\s]+(.*)/i);

            let qIdx = index;
            let contentToMatch = line;
            let letterIndex = -1;

            if (numberedLetter) {
                qIdx = parseInt(numberedLetter[1], 10) - 1;
                letterIndex = answerTokenToIndex(numberedLetter[2]);
                contentToMatch = numberedLetter[3].trim();
            } else if (numberedContent) {
                qIdx = parseInt(numberedContent[1], 10) - 1;
                contentToMatch = numberedContent[2];
                const embedded = contentToMatch.match(/^([a-dA-D])[\.\:\-\)\s]+(.*)$/i);
                if (embedded) {
                    letterIndex = answerTokenToIndex(embedded[1]);
                    contentToMatch = embedded[2].trim();
                }
            } else if (rawLabelMatch) {
                letterIndex = answerTokenToIndex(rawLabelMatch[1]);
                contentToMatch = rawLabelMatch[2].trim();
            }

            const targetQ = newQuestions[qIdx];
            if (!targetQ) return;

            if (!contentToMatch) {
                if (letterIndex >= 0 && applyLetterSlot(targetQ, letterIndex)) count++;
                return;
            }

            const normalizedKey = normalize(stripLeadingLetterLabel(contentToMatch));
            if (!normalizedKey) {
                if (letterIndex >= 0 && applyLetterSlot(targetQ, letterIndex)) count++;
                return;
            }

            let bestMatchIdx = -1;
            let maxSimilarity = 0;

            targetQ.options.forEach((opt, optIdx) => {
                const normalizedOpt = normalize(stripLeadingLetterLabel(opt));
                if (!normalizedOpt) return;

                let similarity = 0;
                if (normalizedOpt === normalizedKey) {
                    similarity = 1.0;
                } else if (normalizedKey.includes(normalizedOpt) || normalizedOpt.includes(normalizedKey)) {
                    similarity = Math.min(normalizedOpt.length, normalizedKey.length) / Math.max(normalizedOpt.length, normalizedKey.length);
                }

                if (similarity > maxSimilarity) {
                    maxSimilarity = similarity;
                    bestMatchIdx = optIdx;
                }
            });

            if (maxSimilarity > 0.6) {
                targetQ.correctAnswer = [targetQ.options[bestMatchIdx]];
                count++;
            } else if (letterIndex >= 0 && applyLetterSlot(targetQ, letterIndex)) {
                count++;
            }
        });

        if (count > 0) {
            setQuestions(newQuestions);
            setAnswerChecks({});
            toast.success(`Đã tự động nhận diện và cập nhật ${count} đáp án dựa trên nội dung!`);
            setAnswerKeyPaste("");
            setShowAnswerKeyPaste(false);
        } else {
            toast.error("Không tìm thấy nội dung đáp án tương ứng trong các câu hỏi.");
        }
    };

    function finalizeQuestion(q: Partial<Question>): Question {
        const finalized: Question = {
            id: q.id!,
            text: q.text?.trim() || "",
            type: (q.correctAnswer?.length || 0) > 1 ? "multiple" : (q.type as any || "single"),
            options: q.options?.length ? q.options : ["Lựa chọn A", "Lựa chọn B", "Lựa chọn C", "Lựa chọn D"],
            correctAnswer: q.correctAnswer?.slice(0, 1) || [],
            hint: q.hint || "",
            explanation: q.explanation || ""
        };
        if (finalized.type === "single" || finalized.type === "mixed") {
            finalized.options = [...finalized.options];
            while (finalized.options.length < 4) finalized.options.push("");
        }
        return finalized;
    }

    const parseTextToQuestions = (text: string) => {
        const lines = text.split('\n').map(l => l.trim());
        const newQuestions: Question[] = [];
        const draft: { current: DraftQuestion | null } = { current: null };

        const isSequentialNumberedChoice = (num: number) => {
            const currentQ = draft.current;
            if (!currentQ || currentQ.optionStyle === "letter") return false;
            if (num < 1 || num > 4) return false;
            const count = currentQ.options?.length || 0;
            if (count === 0) return num === 1;
            return num === count + 1;
        };

        const rememberAnswer = (answerIndex: number) => {
            const currentQ = draft.current;
            if (!currentQ || answerIndex < 0) return;
            const opt = currentQ.options?.[answerIndex];
            if (opt) currentQ.correctAnswer = [opt];
            else currentQ.pendingAnswerIndex = answerIndex;
        };

        const pushCurrent = () => {
            const currentQ = draft.current;
            if (!currentQ) return;
            if ((currentQ.correctAnswer?.length || 0) === 0 && currentQ.pendingAnswerIndex != null) {
                const opt = currentQ.options?.[currentQ.pendingAnswerIndex];
                if (opt) currentQ.correctAnswer = [opt];
            }
            newQuestions.push(finalizeQuestion(currentQ));
            draft.current = null;
        };

        // Giai đoạn 1: Tách câu hỏi và lựa chọn
        for (let i = 0; i < lines.length; i++) {
            const originalLine = lines[i];
            if (!originalLine) continue;

            // Phát hiện marker đáp án đúng: gạch chân (từ HTML) hoặc marker tùy chỉnh
            const isHighlighted = originalLine.includes('<mark>');
            const isUnderlined = originalLine.includes('<u>') || originalLine.includes('<ins>') || originalLine.includes('__u__');
            const isBold = originalLine.includes('<b>') || originalLine.includes('<strong>') || originalLine.includes('__b__');

            // Làm sạch dòng để so khớp (xóa tag gạch chân, in đậm và highlight)
            const line = originalLine
                .replace(/<\/?(u|ins|b|strong|mark)\b[^>]*>/g, "")
                .replace(/__u__|__b__/g, "")
                .trim();

            // Bảng đáp án ("Đáp án", "Đáp án: 1A 2B"). "Đáp án: B" vẫn là đáp án của câu hiện tại.
            const keyHeader = line.match(/^(?:Bảng đáp án|Answer Key|Answers|Key|Đáp án)\s*[:\-]?\s*(.*)$/i);
            if (keyHeader) {
                const rest = keyHeader[1].trim();
                const isTable = !rest || /(\d+)\s*[\.\:\-\)]?\s*[a-dA-D]\b/i.test(rest);
                if (isTable) {
                    pushCurrent();
                    break;
                }
            }

            const explicitQuestionMatch = line.match(/^(?:Câu|Question|Q)\s*(\d+)[\.\:\/\-)]\s*(.*)/i);
            const letterOptionMatch = line.match(/^[\*\(\[]?([a-dA-D])[\.\:\/\-\)\]\*]{1,3}\s*(.*)/i);
            const numberedChoiceMatch = line.match(/^[\*\(\[]?([1-4])[\.\:\/\-\)\]\*]{1,3}\s*(.*)/i);
            const implicitQuestionMatch = line.match(/^(\d+)[\.\:\/\-)]\s*(.*)/i);
            const answerLineMatch = line.match(/^(?:Đáp án(?:\s+đúng)?|Answer|Ans|ĐA)\s*[:\-]?\s*([a-dA-D1-4])\b/i);

            const startQuestion = (rawText: string) => {
                pushCurrent();
                const pulled = stripAnswerMarker(rawText);
                draft.current = {
                    id: Math.random().toString(36).substr(2, 9),
                    text: pulled.text,
                    type: "single",
                    options: [],
                    correctAnswer: [],
                    hint: "",
                    explanation: "",
                    pendingAnswerIndex: pulled.answerIndex
                };
            };

            const currentQ = draft.current;
            const questionMatch = explicitQuestionMatch || (
                !(letterOptionMatch && currentQ) &&
                !(numberedChoiceMatch && isSequentialNumberedChoice(parseInt(numberedChoiceMatch?.[1] || "0", 10))) &&
                implicitQuestionMatch
            );

            if (questionMatch) {
                startQuestion(originalLine.trim());
            } else if (currentQ && (letterOptionMatch || (numberedChoiceMatch && isSequentialNumberedChoice(parseInt(numberedChoiceMatch[1], 10))))) {
                const optionMatch = letterOptionMatch || numberedChoiceMatch!;
                const isNumbered = !letterOptionMatch;
                currentQ.optionStyle = isNumbered ? "number" : "letter";

                const isInlineCorrect = line.startsWith('*') ||
                    line.includes('**') ||
                    (line.startsWith('[') && line.includes(']')) ||
                    isUnderlined || isBold || isHighlighted;

                const bodyStart = originalLine.indexOf(optionMatch[2]);
                let formattedOpt = bodyStart >= 0 ? originalLine.substring(bodyStart) : optionMatch[2];
                if (isNumbered) formattedOpt = stripLeadingLetterLabel(formattedOpt);

                currentQ.options?.push(formattedOpt);
                if (isInlineCorrect) {
                    if (!currentQ.correctAnswer) currentQ.correctAnswer = [];
                    if (!currentQ.correctAnswer.includes(formattedOpt)) {
                        currentQ.correctAnswer.push(formattedOpt);
                    }
                    currentQ.pendingAnswerIndex = undefined;
                }
            } else if (currentQ && answerLineMatch) {
                rememberAnswer(answerTokenToIndex(answerLineMatch[1]));
            } else if (currentQ) {
                const pulled = stripAnswerMarker(line);
                currentQ.text += "\n" + pulled.text;
                if (pulled.answerIndex != null) rememberAnswer(pulled.answerIndex);
            }
        }
        pushCurrent();

        // Giai đoạn 2: Tìm bảng đáp án ở cuối (nếu có)
        // Tìm đoạn text bắt đầu bằng "Đáp án", "Bảng đáp án", "Answer Key"
        const answerKeyIndex = lines.findIndex(l => {
            const plain = l
                .replace(/<\/?(?:u|ins|b|strong|mark)\b[^>]*>/g, "")
                .replace(/__u__|__b__/g, "")
                .trim();
            const header = plain.match(/^(?:Bảng đáp án|Answer Key|Answers|Key|Đáp án)\s*[:\-]?\s*(.*)$/i);
            if (!header) return false;
            const rest = header[1].trim();
            return !rest || /(\d+)\s*[\.\:\-\)]?\s*[a-dA-D]\b/i.test(rest);
        });
        if (answerKeyIndex !== -1) {
            const headerPlain = lines[answerKeyIndex]
                .replace(/<\/?(?:u|ins|b|strong|mark)\b[^>]*>/g, "")
                .replace(/__u__|__b__/g, "")
                .trim();
            const inlineKey = headerPlain.replace(/^(?:Bảng đáp án|Answer Key|Answers|Key|Đáp án)\s*[:\-]?\s*/i, "");
            const answerKeyLines = [inlineKey, ...lines.slice(answerKeyIndex + 1)].filter(l => l.trim());
            answerKeyLines.forEach(line => {
                // Khớp định dạng: "1.A", "2: B", "3-C", "4) D", "5A", "6 B"
                const matches = line.matchAll(/(\d+)[\.\:\-\)\s]*([a-dA-D])\b/gi);
                for (const match of matches) {
                    const qIdx = parseInt(match[1]) - 1;
                    const ansChar = match[2].toUpperCase();
                    const charCode = ansChar.charCodeAt(0) - 65;

                    if (newQuestions[qIdx]) {
                        const targetOption = newQuestions[qIdx].options[charCode];
                        if (targetOption) {
                            newQuestions[qIdx].correctAnswer = [targetOption];
                        }
                    }
                }
            });
        }

        return newQuestions;
    };

    const handleQuickPaste = () => {
        if (!quickPaste.trim()) return;
        const newQs = parseTextToQuestions(quickPaste);
        if (newQs.length > 0) {
            setAnswerChecks({});
            setQuestions(prev => [...prev.filter(q => q.text !== ""), ...newQs]);
            toast.success(`Đã thêm ${newQs.length} câu hỏi từ nội dung dán!`);
            setQuickPaste("");
            setShowQuickPaste(false);
        } else {
            toast.error("Không tìm thấy cấu trúc câu hỏi hợp lệ (ví dụ: Câu 1, A, B...)");
        }
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsImporting(true);
        const toastId = toast.loading("Đang phân tích tài liệu...");
        try {
            const arrayBuffer = await file.arrayBuffer();

            // Sử dụng convertToHtml để giữ lại định dạng như gạch chân
            const result = await mammoth.convertToHtml(
                { arrayBuffer },
                {
                    styleMap: [
                        "u => u",
                        "strike => s",
                        "b => b",
                        "highlight => mark"
                    ]
                }
            );

            // Chuyển đổi HTML thành định dạng văn bản theo dòng mà parseTextToQuestions mong đợi
            let text = result.value
                .replace(/<\/p>/g, "\n")
                .replace(/<p[^>]*>/g, "")
                .replace(/<br\s*\/?>/g, "\n")
                // Giữ lại tag <u>, <ins>, <b>, <strong>, <mark>, loại bỏ các tag HTML khác
                .replace(/<(?!(\/)?(u|ins|b|strong|mark)\b)[^>]+>/g, "");

            const newQuestions = parseTextToQuestions(text);

            if (newQuestions.length > 0) {
                setAnswerChecks({});
                setQuestions(prev => [...prev.filter(q => q.text !== ""), ...newQuestions]);
                toast.success(t.builder.alerts.importSuccess.replace('{count}', String(newQuestions.length)), { id: toastId });
            } else {
                toast.error(t.builder.alerts.importError, { id: toastId });
            }
        } catch (error) {
            console.error("Failed to parse DOCX", error);
            toast.error(t.builder.alerts.docxError, { id: toastId });
        } finally {
            setIsImporting(false);
            if (e.target) e.target.value = '';
        }
    };

    const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 14 * 1024 * 1024) {
            toast.error(translateUI(language, "PDF phải nhỏ hơn 14 MB.", "PDF must be smaller than 14 MB."));
            e.target.value = "";
            return;
        }
        const currentUser = auth.currentUser;
        if (!currentUser) {
            toast.error(t.builder.alerts.loginReq);
            e.target.value = "";
            return;
        }

        setIsImporting(true);
        const toastId = toast.loading(translateUI(language, "Đang đọc PDF và tạo câu hỏi...", "Reading PDF and creating questions..."));
        try {
            const pdfjs = await import("pdfjs-dist");
            pdfjs.GlobalWorkerOptions.workerSrc = new URL(
                "pdfjs-dist/build/pdf.worker.min.mjs",
                import.meta.url
            ).toString();
            const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
            if (pdf.numPages > 30) {
                throw new Error(translateUI(language, "PDF tối đa 30 trang.", "PDF can contain at most 30 pages."));
            }

            const token = await currentUser.getIdToken();
            const formData = new FormData();
            formData.append("file", file);
            const response = await fetch("/api/import-pdf", {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            });
            const result = await response.json();
            if (!response.ok) {
                throw new Error(result.error || (translateUI(language, "Không thể nhập PDF.", "Could not import PDF.")));
            }

            const imageUrls: Array<string | undefined> = new Array(result.questions.length);
            const pageNumbers = [...new Set<number>(
                result.questions
                    .filter((question: { imageCrop?: { width?: number; height?: number } }) =>
                        (question.imageCrop?.width || 0) > 0 && (question.imageCrop?.height || 0) > 0
                    )
                    .map((question: { pageNumber: number }) =>
                        Math.min(pdf.numPages, Math.max(1, question.pageNumber))
                    )
            )];
            for (const pageNumber of pageNumbers) {
                const page = await pdf.getPage(pageNumber);
                const viewport = page.getViewport({ scale: 1.5 });
                const pageCanvas = document.createElement("canvas");
                const context = pageCanvas.getContext("2d");
                if (!context) throw new Error("Could not render a PDF page.");
                pageCanvas.width = Math.ceil(viewport.width);
                pageCanvas.height = Math.ceil(viewport.height);
                await page.render({ canvas: pageCanvas, canvasContext: context, viewport }).promise;

                for (let questionIndex = 0; questionIndex < result.questions.length; questionIndex++) {
                    const question = result.questions[questionIndex] as {
                        pageNumber: number;
                        imageCrop?: { x: number; y: number; width: number; height: number };
                    };
                    const questionPage = Math.min(pdf.numPages, Math.max(1, question.pageNumber));
                    const crop = question.imageCrop;
                    if (questionPage !== pageNumber || !crop) continue;
                    if (
                        crop.x < 0 || crop.y < 0 || crop.width <= 0 || crop.height <= 0 ||
                        crop.x + crop.width > 1 || crop.y + crop.height > 1
                    ) continue;

                    const sx = Math.floor(crop.x * pageCanvas.width);
                    const sy = Math.floor(crop.y * pageCanvas.height);
                    const sw = Math.ceil(crop.width * pageCanvas.width);
                    const sh = Math.ceil(crop.height * pageCanvas.height);
                    if (sw <= 0 || sh <= 0) continue;

                    const cropCanvas = document.createElement("canvas");
                    cropCanvas.width = sw;
                    cropCanvas.height = sh;
                    const cropContext = cropCanvas.getContext("2d");
                    if (!cropContext) throw new Error("Could not crop a PDF illustration.");
                    cropContext.drawImage(pageCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
                    const blob = await new Promise<Blob>((resolve, reject) => {
                        cropCanvas.toBlob(value => value ? resolve(value) : reject(new Error("Could not create an image crop.")), "image/jpeg", 0.9);
                    });
                    const cropFile = new File([blob], `pdf-page-${pageNumber}-question-${questionIndex + 1}.jpg`, { type: "image/jpeg" });
                    const imageRef = ref(storage, `quiz_imports/${currentUser.uid}/${crypto.randomUUID()}.jpg`);
                    await uploadBytes(imageRef, cropFile, { contentType: "image/jpeg" });
                    imageUrls[questionIndex] = await getDownloadURL(imageRef);
                    cropCanvas.width = 0;
                    cropCanvas.height = 0;
                }
                pageCanvas.width = 0;
                pageCanvas.height = 0;
            }

            const importedQuestions: Question[] = result.questions.map(
                (question: {
                    text: string;
                    type: "single" | "multiple" | "open";
                    options: string[];
                    answers: string[];
                }, index: number) => ({
                    id: `pdf-${Date.now()}-${index}`,
                    text: escapeImportedText(question.text),
                    type: question.type,
                    options: question.options.map(escapeImportedText),
                    correctAnswer: question.answers.map(escapeImportedText),
                    hint: "",
                    explanation: "",
                    imageUrl: imageUrls[index],
                })
            );
            setAnswerChecks({});
            setQuestions(prev => [...prev.filter(question => question.text.trim()), ...importedQuestions]);
            if (result.title && (!title.trim() || title === t.builder.untitled)) setTitle(result.title);
            if (result.description && !description.trim()) setDescription(result.description);
            toast.success(
                translateUI(language, "Đã tạo {__AI_UI_0__} câu hỏi. Hãy kiểm tra lại nội dung và đáp án.", "Created {__AI_UI_0__} questions. Review the content and answers.", [(importedQuestions.length)], [(importedQuestions.length)]),
                { id: toastId }
            );
        } catch (error) {
            console.error("Failed to import PDF", error);
            toast.error(error instanceof Error ? error.message : t.builder.alerts.docxError, { id: toastId });
        } finally {
            setIsImporting(false);
            e.target.value = "";
        }
    };

    const handleSave = async () => {
        if (!user) {
            toast.error(t.builder.alerts.loginReq);
            login();
            return;
        }

        if (!title.trim()) {
            toast.warning(t.builder.alerts.noTitle);
            return;
        }

        const toastId = toast.loading(editId ? t.builder.alerts.updateProgress : t.builder.alerts.saveProgress);
        setIsSaving(true);
        let savedQuizId = editId;
        try {
            const normalizedQuestions = questions.map(q =>
                q.type === "single" || q.type === "mixed"
                    ? ensureChoiceOptions(q)
                    : q
            ).map(q => ({
                ...q,
                text: normalizeQuestionNumber(q.text),
            }));
            const finalQuestions = shuffleOptions
                ? balancedShuffleOptions(normalizedQuestions)
                : normalizedQuestions;
            setQuestions(finalQuestions);
            const quizData: Partial<QuizData> = {
                title,
                description,
                subject,
                chapter: chapter === "" ? undefined : Number(chapter),
                chapterName: chapterName.trim() || undefined,
                shuffleOptions,
                imageUrl: imageUrl.trim() || undefined,
                questions: finalQuestions,
            };

            if (editId) {
                // If editing, make sure current user is owner or collaborator
                if (originalQuiz &&
                    originalQuiz.userId !== user.uid &&
                    !originalQuiz.collaborators?.includes(user.email || "")) {
                    toast.error(t.builder.alerts.permissionDenied);
                    setIsSaving(false);
                    return;
                }

                await updateQuiz(editId, quizData);
                toast.success(t.builder.alerts.updateSuccess, { id: toastId });
            } else {
                const newQuizData: QuizData = {
                    ...quizData as QuizData,
                    userId: user.uid,
                    authorName: user.displayName || (translateUI(language, "Ẩn danh", "Anonymous")),
                    authorEmail: user.email || undefined,
                    collaborators: []
                };
                savedQuizId = await saveQuizToFirestore(newQuizData);
                toast.success(t.builder.alerts.saveSuccess, { id: toastId });
                router.push("/my-courses");
            }

            // Create notification for missing answers
            const missingIdx = normalizedQuestions.map((q, i) => q.correctAnswer.length === 0 ? i + 1 : null).filter(n => n !== null);
            if (missingIdx.length > 0 && savedQuizId) {
                await createNotification({
                    userId: user.uid,
                    type: 'missing_answer',
                    title: t.builder.alerts.missingAnswersTitle,
                    message: t.builder.alerts.missingAnswersMsg.replace('{title}', title).replace('{indices}', missingIdx.join(', ')),
                    link: `/questionbuilder?edit=${savedQuizId}`
                });
            }
        } catch (error: any) {
            console.error("Save error:", error);
            const msg = error.code === 'permission-denied'
                ? t.builder.alerts.permissionDenied
                : error.message || t.common.error;
            toast.error(msg, { id: toastId });
        } finally {
            setIsSaving(false);
        }
    };

    const canEdit = !editId || (user && originalQuiz && (originalQuiz.userId === user.uid || originalQuiz.collaborators?.includes(user.email || "")));

    if (isLoading) return <div className="text-center py-20">{t.common.loading}</div>;

    if (editId && !isLoading && !canEdit) {
        return (
            <div className="max-w-4xl mx-auto py-32 text-center space-y-6">
                <div className="inline-flex p-4 bg-red-100 dark:bg-red-900/30 text-red-600 rounded-full">
                    <X className="h-10 w-10" />
                </div>
                <h1 className="text-3xl font-black">{t.builder.tools.noPermissionTitle}</h1>
                <p className="text-zinc-500 max-w-md mx-auto">
                    {t.builder.tools.noPermissionDesc}
                </p>
                <Button onClick={() => router.push("/my-courses")}>{t.builder.tools.backToMyCourses}</Button>
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto space-y-8 pb-20 pt-10">
            {/* Consolidated Sticky Action Bar */}
            <div className="sticky top-24 z-40 -mx-2 px-2 py-2 pointer-events-none sm:-mx-4 sm:px-4">
                <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 pointer-events-auto rounded-2xl border-[1.5px] border-[rgba(var(--border),0.24)] bg-[rgba(var(--card),0.92)] p-2 shadow-[0_6px_0_rgba(var(--shadow-rgb),0.08),0_18px_40px_-10px_rgba(var(--shadow-rgb),0.22)] backdrop-blur-xl md:flex-nowrap md:rounded-full md:px-3 md:py-2.5">
                    <div className="flex min-w-0 flex-1 items-center gap-2 pl-1">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => router.back()}
                            aria-label={translateUI(language, "Quay lại", "Go back")}
                            className="h-9 w-9 shrink-0 rounded-full text-[rgb(var(--muted-foreground))] hover:bg-[rgb(var(--muted))]/60 hover:text-[rgb(var(--foreground))]"
                        >
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                        <div className="min-w-0">
                            <h2 className="truncate text-sm font-black text-[rgb(var(--foreground))]">
                                {title || t.builder.untitled}
                            </h2>
                            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[rgb(var(--muted-foreground))]">
                                <span>{editId ? (translateUI(language, 'Đang chỉnh sửa', 'Editing')) : (translateUI(language, 'Tạo mới', 'New Quiz'))}</span>
                                <span aria-hidden="true">•</span>
                                <span>{questions.length} {translateUI(language, 'câu', 'qs')}</span>
                            </div>
                        </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 md:gap-2">
                        {/* Jump to Empty (Inline in flex, never overlaps) */}
                        <AnimatePresence>
                            {questions.some(q => q.correctAnswer.length === 0) && (
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.9 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={{ opacity: 0, scale: 0.9 }}
                                    className="shrink-0"
                                >
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => {
                                            const firstEmptyIdx = questions.findIndex(q => q.correctAnswer.length === 0);
                                            const el = document.getElementById(`question-${questions[firstEmptyIdx].id}`);
                                            el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                        }}
                                        className="h-9 whitespace-nowrap rounded-full border-amber-500/40 bg-amber-500/12 px-3 text-xs font-black text-amber-600 shadow-none hover:bg-amber-500 hover:text-white dark:text-amber-300"
                                    >
                                        <Zap className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                                        <span className="hidden lg:inline">{t.builder.tools.jumpToEmpty}</span>
                                        <span className="ml-1 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] leading-none lg:ml-1.5">
                                            {questions.filter(q => q.correctAnswer.length === 0).length}
                                        </span>
                                    </Button>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        <Button
                            type="button"
                            variant="ghost"
                            className="h-9 whitespace-nowrap rounded-full px-3 text-xs font-bold text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]"
                            disabled={isSaving}
                            onClick={() => router.back()}
                        >
                            {t.builder.cancel}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            aria-label={translateUI(language, "AI kiểm tra tất cả đáp án", "Check all answers with AI")}
                            title={translateUI(language, "AI kiểm tra tất cả đáp án", "Check all answers with AI")}
                            className="h-9 gap-1.5 whitespace-nowrap rounded-full border-sky-500/35 px-3.5 text-xs font-bold text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"
                            disabled={isCheckingAnswers || isSaving}
                            onClick={handleCheckAllAnswers}
                        >
                            {isCheckingAnswers
                                ? <div className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-sky-500 border-t-transparent" />
                                : <Sparkles className="h-3.5 w-3.5 shrink-0" />}
                            <span className="hidden sm:inline">
                                {isCheckingAnswers && answerCheckProgress
                                    ? `${translateUI(language, "Đang kiểm tra", "Checking")} ${answerCheckProgress.completed}/${answerCheckProgress.total}`
                                    : translateUI(language, "AI kiểm tra tất cả", "Check all with AI")}
                            </span>
                        </Button>
                        <Button
                            type="button"
                            onClick={handleSave}
                            className="h-9 gap-1.5 whitespace-nowrap rounded-full px-4 text-xs font-black md:h-10 md:px-5 md:text-sm"
                            disabled={isSaving}
                        >
                            {isSaving ? (
                                <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" />
                            ) : (
                                <Save className="h-4 w-4 shrink-0" />
                            )}
                            <span className="hidden sm:inline">
                                {isSaving
                                    ? (editId ? t.builder.alerts.updateProgress : t.builder.alerts.saveProgress)
                                    : (editId ? (translateUI(language, 'Cập nhật', 'Update')) : t.builder.save)
                                }
                            </span>
                        </Button>
                    </div>
                </div>
            </div>
            <p className="text-center text-xs text-[rgb(var(--muted-foreground))]">
                {translateUI(language, "Khi bấm kiểm tra, nội dung câu hỏi và đáp án sẽ được gửi đến Gemini. Hãy xem lại gợi ý AI trước khi lưu.", "Clicking check sends question and answer text to Gemini. Review AI suggestions before saving.")}
            </p>

            {/* Quiz Header Info */}
            <div className="space-y-4 text-center mt-8 px-4">
                <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onFocus={() => handleFocusQuestion(null)}
                    className="w-full text-center text-2xl md:text-5xl font-black bg-transparent border-none focus:outline-none placeholder-zinc-300 dark:placeholder-zinc-700 text-zinc-900 dark:text-white transition-all tracking-tight"
                    placeholder={t.builder.untitled}
                />
                <div className="flex flex-col gap-3 max-w-2xl mx-auto bg-zinc-50 dark:bg-zinc-900/40 p-4 rounded-3xl border border-zinc-200/50 dark:border-white/5 shadow-sm">
                    <div className="flex flex-col sm:flex-row items-center gap-3 w-full">
                        <div className="relative w-full sm:flex-[1.5]">
                            <BookOpen className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-sky-400" />
                            <Input
                                value={subject}
                                onChange={(e) => setSubject(e.target.value)}
                                onFocus={() => handleFocusQuestion(null)}
                                className="pl-10 h-10 rounded-2xl bg-white dark:bg-zinc-800/80 border-sky-100 dark:border-sky-900/30 focus:ring-sky-500 text-sm font-bold"
                                placeholder={translateUI(language, "Tên môn học/Nhóm...", "Subject/Group name...")}
                            />
                        </div>
                        <div className="relative w-full sm:w-[100px] shrink-0">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-sky-400">#</span>
                            <Input
                                type="number"
                                value={chapter}
                                onChange={(e) => setChapter(e.target.value === "" ? "" : Number(e.target.value))}
                                onFocus={() => handleFocusQuestion(null)}
                                className="pl-8 h-10 rounded-2xl bg-white dark:bg-zinc-800/80 border-sky-100 dark:border-sky-900/30 focus:ring-sky-500 text-sm font-bold text-center"
                                placeholder={translateUI(language, "Chương...", "Chap...")}
                                min={1}
                            />
                        </div>
                        <div className="relative w-full sm:flex-[2]">
                            <BookOpen className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-sky-400" />
                            <Input
                                value={chapterName}
                                onChange={(e) => setChapterName(e.target.value)}
                                onFocus={() => handleFocusQuestion(null)}
                                className="pl-10 h-10 rounded-2xl bg-white dark:bg-zinc-800/80 border-sky-100 dark:border-sky-900/30 focus:ring-sky-500 text-sm font-bold"
                                placeholder={translateUI(language, "Tên chương (ví dụ: Hàm số)...", "Chapter name...")}
                            />
                        </div>
                    </div>
                    <Textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        onFocus={() => handleFocusQuestion(null)}
                        className="w-full text-center sm:text-left border-none resize-none shadow-none text-zinc-400 font-medium bg-transparent focus:ring-0 text-sm min-h-[40px] py-1 px-3"
                        placeholder={t.builder.descPlaceholder}
                        rows={1}
                    />
                    <div className="flex items-center gap-2">
  <Input
    value={imageUrl}
    onChange={(e) => setImageUrl(e.target.value)}
    className="flex-1 text-center sm:text-left rounded-2xl bg-white dark:bg-zinc-800/80 border-sky-100 dark:border-sky-900/30 focus:ring-sky-500 text-sm font-medium"
    placeholder={translateUI(language, "URL ảnh bìa (tuỳ chọn)...", "Cover image URL (optional)...")}
  />
  <label htmlFor="coverImageUpload" className="cursor-pointer">
    <Upload className="h-5 w-5 text-sky-600" />
    <input
      id="coverImageUpload"
      type="file"
      accept="image/*"
      className="hidden"
      onChange={async (e) => {
        const file = e.target.files?.[0];
        if (file) {
          try {
            const url = await uploadImageToCloudinary(file);
            setImageUrl(url);
            toast.success(translateUI(language, 'Tải ảnh lên thành công!', 'Image uploaded successfully!'));
          } catch (err) {
            console.error(err);
            toast.error(translateUI(language, 'Lỗi tải ảnh lên', 'Upload failed'));
          }
        }
      }}
    />
  </label>
</div>
                    <div className="flex items-center gap-2 px-3 pt-2">
                        <input
                            type="checkbox"
                            id="shuffleOptions"
                            checked={shuffleOptions}
                            onChange={(e) => setShuffleOptions(e.target.checked)}
                            className="w-4 h-4 text-sky-600 rounded border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800"
                        />
                        <label htmlFor="shuffleOptions" className="text-sm font-bold text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                            {translateUI(language, 'Xáo trộn đáp án (khi luyện tập/thi)', 'Shuffle options (during practice/exam)')}
                        </label>
                    </div>
                </div>
            </div>

            {/* Toolbar - Optimized for Responsive */}
            <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 bg-zinc-50 dark:bg-zinc-900/50 p-4 rounded-3xl border border-zinc-200/50 dark:border-white/5 mx-4">
                <div className="flex flex-wrap gap-2 justify-center md:justify-start">
                    <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-500 hover:text-red-600 hover:bg-red-50 gap-2 rounded-full h-10 px-4"
                        onClick={() => setShowDeleteAllDialog(true)}
                    >
                        <Trash2 className="h-4 w-4" />
                        <span className="text-xs font-bold uppercase tracking-wide">{t.builder.tools.deleteAll}</span>
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="text-zinc-500 hover:bg-zinc-100 gap-2 rounded-full h-10 px-4"
                        onClick={() => setShowRangeDeleteInput(!showRangeDeleteInput)}
                    >
                        <Eraser className="h-4 w-4" />
                        <span className="text-xs font-bold uppercase tracking-wide">{t.builder.tools.deleteRange}</span>
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="text-violet-500 hover:text-violet-600 hover:bg-violet-50 dark:hover:bg-violet-900/20 gap-2 rounded-full h-10 px-4"
                        onClick={() => setShowResetFormatInput(!showResetFormatInput)}
                    >
                        <RotateCcw className="h-4 w-4" />
                        <span className="text-xs font-bold uppercase tracking-wide">{translateUI(language, 'Reset định dạng', 'Reset Format')}</span>
                    </Button>
                    <div className="flex items-center gap-2 bg-zinc-100 dark:bg-zinc-800 rounded-full px-3 h-10 ml-2">
                        <span className="text-xs font-bold text-zinc-500 uppercase hidden sm:block">{translateUI(language, 'Câu hỏi:', 'Question:')}</span>
                        <Button 
                            variant="ghost" size="sm" 
                            className="h-7 w-8 p-0 text-zinc-600 hover:text-zinc-900 font-bold" 
                            onClick={() => setQuestions(qs => qs.map(q => ({ ...q, fontSize: Math.max(12, (q.fontSize || 16) - 2) })))}
                            title="Giảm cỡ chữ tất cả câu hỏi"
                        >A-</Button>
                        <Button 
                            variant="ghost" size="sm" 
                            className="h-7 w-8 p-0 text-zinc-600 hover:text-zinc-900 font-bold" 
                            onClick={() => setQuestions(qs => qs.map(q => ({ ...q, fontSize: Math.min(48, (q.fontSize || 16) + 2) })))}
                            title="Tăng cỡ chữ tất cả câu hỏi"
                        >A+</Button>
                        <div className="w-px h-5 bg-zinc-300 dark:bg-zinc-600 mx-1" />
                        <span className="text-xs font-bold text-emerald-600 uppercase hidden sm:block">{translateUI(language, 'Đáp án:', 'Answer:')}</span>
                        <Button 
                            variant="ghost" size="sm" 
                            className="h-7 w-8 p-0 text-emerald-600 hover:text-emerald-900 font-bold" 
                            onClick={() => setQuestions(qs => qs.map(q => ({ ...q, answerFontSize: Math.max(12, (q.answerFontSize || 14) - 2) })))}
                            title="Giảm cỡ chữ đáp án tất cả"
                        >A-</Button>
                        <Button 
                            variant="ghost" size="sm" 
                            className="h-7 w-8 p-0 text-emerald-600 hover:text-emerald-900 font-bold" 
                            onClick={() => setQuestions(qs => qs.map(q => ({ ...q, answerFontSize: Math.min(48, (q.answerFontSize || 14) + 2) })))}
                            title="Tăng cỡ chữ đáp án tất cả"
                        >A+</Button>
                    </div>
                </div>

                <div className="flex flex-wrap gap-2 justify-center md:justify-end">
                    <Button
                        variant="outline"
                        className="gap-2 border-sky-500/20 hover:bg-sky-50 dark:hover:bg-sky-950/30 rounded-full h-10 px-4 text-xs font-bold"
                        onClick={() => setShowQuickPaste(!showQuickPaste)}
                    >
                        <ClipboardList className="h-4 w-4 text-sky-500" />
                        {showQuickPaste ? t.builder.tools.quickPasteHide : t.builder.tools.quickPaste}
                    </Button>
                    <Button
                        variant="outline"
                        className="gap-2 border-emerald-500/20 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-full h-10 px-4 text-xs font-bold"
                        onClick={() => setShowAnswerKeyPaste(!showAnswerKeyPaste)}
                    >
                        <Sparkles className="h-4 w-4 text-emerald-500" />
                        {showAnswerKeyPaste ? t.builder.tools.answerKeyHide : t.builder.tools.answerKey}
                    </Button>
                    <div className="relative">
                        <input
                            type="file"
                            accept=".pdf,application/pdf"
                            onChange={handlePdfUpload}
                            disabled={isImporting}
                            className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-not-allowed"
                        />
                        <Button variant="outline" disabled={isImporting} className="gap-2 border-violet-200 rounded-full h-10 px-4 text-xs font-bold bg-white dark:bg-zinc-800 shadow-sm">
                            <FileUp className="h-4 w-4 text-violet-500" />
                            {isImporting ? t.builder.importingPdf : t.builder.importPdfBtn}
                        </Button>
                    </div>
                    <span className="w-full text-center text-[10px] text-zinc-400 md:w-auto">
                        {translateUI(language, "PDF gửi tới Gemini; ảnh minh họa lưu trên Cloudinary.", "PDF sent to Gemini; illustration crops stored in Cloudinary.")}
                    </span>
                    <div className="relative">
                        <input
                            type="file"
                            accept=".docx"
                            onChange={handleFileUpload}
                            disabled={isImporting}
                            className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                        <Button variant="outline" disabled={isImporting} className="gap-2 border-zinc-200/50 rounded-full h-10 px-4 text-xs font-bold bg-white dark:bg-zinc-800 shadow-sm">
                            <FileUp className="h-4 w-4 text-zinc-500" />
                            {isImporting ? t.builder.importing : t.builder.importBtn}
                        </Button>
                    </div>
                </div>

                <div className="flex-1 min-w-[200px] relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                    <Input
                        placeholder={translateUI(language, "Tìm kiếm câu hỏi...", "Search questions...")}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9 h-10 rounded-full bg-white dark:bg-zinc-800 border-zinc-200/50 dark:border-white/5 focus:ring-sky-500/20 transition-all text-xs font-medium"
                    />
                    {searchQuery && (
                        <button 
                            onClick={() => setSearchQuery("")}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>
            </div>

            {/* Range Delete Input */}
            {showRangeDeleteInput && (
                <Card className="bg-red-50/30 dark:bg-red-950/10 border-red-500/20 animation-scale-in">
                    <CardContent className="pt-6 flex gap-4 items-end">
                        <div className="flex-1 space-y-2">
                            <label className="text-xs font-bold uppercase text-red-600">{t.builder.tools.deleteRangeLabel}</label>
                            <Input
                                placeholder={t.builder.tools.deleteRangePlaceholder}
                                value={deleteRangeText}
                                onChange={(e) => setDeleteRangeText(e.target.value)}
                                className="bg-white dark:bg-black/20"
                            />
                        </div>
                        <Button variant="destructive" onClick={deleteByRange} disabled={!deleteRangeText.trim()}>
                            {t.builder.tools.deleteBtn}
                        </Button>
                    </CardContent>
                </Card>
            )}

            {/* Reset Format Panel */}
            {showResetFormatInput && (
                <Card className="bg-violet-50/30 dark:bg-violet-950/10 border-violet-500/20 animation-scale-in">
                    <CardContent className="pt-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold flex items-center gap-2 text-violet-700 dark:text-violet-400">
                                <RotateCcw className="h-4 w-4" />
                                {translateUI(language, 'Reset định dạng chữ', 'Reset Text Formatting')}
                            </h3>
                            <span className="text-xs text-zinc-400">
                                {translateUI(language, 'Xóa toàn bộ bold, highlight, italic khỏi nội dung', 'Strips bold, highlight, italic from content')}
                            </span>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-3">
                            <div className="flex-1 space-y-2">
                                <label className="text-xs font-bold uppercase text-violet-600">
                                    {translateUI(language, 'Theo số câu (ví dụ: 1-5, 8, 10)', 'By question numbers (e.g. 1-5, 8, 10)')}
                                </label>
                                <div className="flex gap-2">
                                    <Input
                                        placeholder={translateUI(language, 'VD: 1-3, 5, 8', 'e.g. 1-3, 5, 8')}
                                        value={resetFormatRangeText}
                                        onChange={(e) => setResetFormatRangeText(e.target.value)}
                                        className="bg-white dark:bg-black/20"
                                    />
                                    <Button
                                        variant="outline"
                                        className="border-violet-400 text-violet-600 hover:bg-violet-50 shrink-0"
                                        onClick={resetFormatByRange}
                                        disabled={!resetFormatRangeText.trim()}
                                    >
                                        <RotateCcw className="h-4 w-4 mr-1" />
                                        {translateUI(language, 'Reset theo câu', 'Reset Range')}
                                    </Button>
                                </div>
                            </div>
                            <div className="flex items-end">
                                <Button
                                    className="bg-violet-600 hover:bg-violet-700 text-white gap-2 w-full sm:w-auto"
                                    onClick={resetAllFormat}
                                >
                                    <RotateCcw className="h-4 w-4" />
                                    {translateUI(language, 'Reset toàn bộ', 'Reset All')}
                                </Button>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Quick Answer Key Paste Area */}
            {showAnswerKeyPaste && (
                <Card className="bg-emerald-50/30 dark:bg-emerald-950/10 border-emerald-500/20 animation-scale-in">
                    <CardContent className="pt-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold flex items-center gap-2">
                                <Sparkles className="h-4 w-4 text-emerald-500" /> {t.builder.tools.answerKey}
                            </h3>
                            <span className="text-xs text-[rgb(var(--muted-foreground))]">
                                {t.builder.tools.answerKeyHelp}
                            </span>
                        </div>
                        <Textarea
                            className="min-h-[100px] font-mono text-sm bg-white dark:bg-black/20"
                            placeholder={t.builder.tools.answerKeyPlaceholder}
                            value={answerKeyPaste}
                            onChange={(e) => setAnswerKeyPaste(e.target.value)}
                        />
                        <div className="flex justify-end">
                            <Button onClick={handleApplyAnswerKey} disabled={!answerKeyPaste.trim()} className="rounded-full px-8 bg-emerald-600 hover:bg-emerald-700 text-white border-0">
                                {t.builder.tools.applyAnswerBtn}
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Quick Paste Area */}
            {showQuickPaste && (
                <Card className="bg-sky-50/30 dark:bg-sky-950/10 border-sky-500/20 animation-scale-in">
                    <CardContent className="pt-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold flex items-center gap-2">
                                <Sparkles className="h-4 w-4 text-sky-500" /> {t.builder.tools.quickPaste}
                            </h3>
                            <span className="text-xs text-[rgb(var(--muted-foreground))]">
                                {t.builder.tools.quickPasteHelp}
                            </span>
                        </div>
                        <Textarea
                            className="min-h-[200px] font-mono text-sm bg-white dark:bg-black/20"
                            placeholder={t.builder.tools.quickPastePlaceholder}
                            value={quickPaste}
                            onChange={(e) => setQuickPaste(e.target.value)}
                        />
                        <div className="flex justify-end">
                            <Button onClick={handleQuickPaste} disabled={!quickPaste.trim()} className="rounded-full px-8">
                                {t.builder.tools.applyBtn}
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            <div className="grid gap-6">
                {questions
                    .map((q, idx) => ({ q, idx }))
                    .filter(({ q }) => 
                        q.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        q.options.some(opt => opt.toLowerCase().includes(searchQuery.toLowerCase()))
                    )
                    .map(({ q, idx }) => (
                        <div id={`question-${q.id}`} key={q.id}>
                            <QuestionCard
                                index={idx}
                                question={q}
                                activeEditors={presences.filter(p => p.editingQuestionId === q.id)}
                                onUpdate={updateQuestion}
                                onDelete={deleteQuestion}
                                onDuplicate={duplicateQuestion}
                                onFocus={handleFocusQuestion}
                                answerCheck={answerChecks[q.id]}
                                onApplyAIAnswer={handleApplyAIAnswer}
                            />
                        </div>
                    ))}
                {searchQuery && questions.filter(q => 
                    q.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    q.options.some(opt => opt.toLowerCase().includes(searchQuery.toLowerCase()))
                ).length === 0 && (
                    <div className="text-center py-20 bg-zinc-50 dark:bg-zinc-900/30 rounded-3xl border-2 border-dashed border-zinc-200 dark:border-white/5">
                        <Search className="h-10 w-10 mx-auto mb-4 text-zinc-300" />
                        <p className="text-zinc-500 font-bold">{translateUI(language, 'Không tìm thấy câu hỏi nào khớp với từ khóa', 'No questions match your search')}</p>
                        <Button variant="ghost" onClick={() => setSearchQuery("")} className="text-sky-500 mt-2 hover:bg-sky-50">
                            {translateUI(language, 'Xóa tìm kiếm', 'Clear search')}
                        </Button>
                    </div>
                )}
            </div>

            <div className="flex flex-col items-center gap-4 mt-8">
                <Button onClick={addQuestion} size="lg" className="w-full md:w-auto px-8 rounded-full shadow-lg hover:shadow-xl transition-all hover:-translate-y-1">
                    <Plus className="mr-2 h-5 w-5" /> {t.builder.addQuestion}
                </Button>
            </div>

            <ConfirmDialog
                isOpen={showDeleteAllDialog}
                title={t.builder.dialogs.deleteAllTitle}
                description={t.builder.dialogs.deleteAllDesc}
                confirmText={t.builder.dialogs.deleteConfirm}
                cancelText={t.builder.cancel}
                variant="danger"
                onConfirm={deleteAllQuestions}
                onCancel={() => setShowDeleteAllDialog(false)}
            />
        </div>
    );
}
