"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Send, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { LustioMascot } from "@/components/character/LustioMascot";

interface ChatMessage {
    role: "user" | "assistant";
    text: string;
}

interface ChatQuota {
    freeRemaining: number;
    freeMonthlyLimit: number;
    snowyCoins: number;
    costPerQuestion: number;
    chargedCoins?: number;
    enabled: boolean;
    unlimited: boolean;
    accessType?: "limited" | "unlimited" | "vip" | "disabled";
}

interface ChatResponse {
    reply?: unknown;
    error?: string;
    balance?: number;
    required?: number;
    quota?: ChatQuota;
}

async function readApiJson<T>(response: Response, language: string): Promise<T> {
    if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error(translateUI(language, "API chat trả về trang không phải JSON (HTTP {__AI_UI_0__}). Hãy kiểm tra terminal của máy chủ.", "The chat API returned a non-JSON page (HTTP {__AI_UI_0__}). Check the server terminal.", [(response.status)], [(response.status)]));
    }

    try {
        return await response.json() as T;
    } catch {
        throw new Error(translateUI(language, "API chat trả về JSON không hợp lệ.", "The chat API returned invalid JSON."));
    }
}

const initialMessages: ChatMessage[] = [{
    role: "assistant",
    text: "Xin chào! Bạn có thể hỏi mình về bài học, kiến thức hoặc nhờ giải thích một câu hỏi.",
}];

function getRequestErrorMessage(error: unknown, language: string, fallback: string) {
    if (error instanceof TypeError && error.message === "Failed to fetch") {
        return translateUI(language, "Không kết nối được máy chủ AI. Hãy khởi động lại ứng dụng và kiểm tra API /api/ai-chat.", "Could not connect to the AI server. Restart the app and check the /api/ai-chat endpoint.");
    }
    return error instanceof Error ? error.message : fallback;
}

export function AIChatWidget() {
    const { user, loading: authLoading, login, refreshUserData } = useAuth();
    const { language } = useLanguage();
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
    const [message, setMessage] = useState("");
    const [isSending, setIsSending] = useState(false);
    const [error, setError] = useState("");
    const [quotaState, setQuotaState] = useState<{ userId: string; quota: ChatQuota } | null>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const quota = user && quotaState?.userId === user.uid ? quotaState.quota : null;

    useEffect(() => {
        if (isOpen) messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, isOpen]);

    useEffect(() => {
        if (!isOpen || !user) return;

        let cancelled = false;
        const loadQuota = async () => {
            try {
                const idToken = await user.getIdToken();
                const response = await fetch("/api/ai-chat", {
                    headers: { Authorization: `Bearer ${idToken}` },
                    cache: "no-store",
                });
                const result = await readApiJson<ChatQuota & { error?: string }>(response, language);
                if (!response.ok) {
                    if (result.error === "AI_CHAT_VIP_RESTRICTED") {
                        setError(translateUI(language, "Tài khoản VIP chỉ dùng chatbot nghe nhạc.", "VIP accounts can only use the music chatbot."));
                        return;
                    }
                    if (result.error === "AI_CHAT_VIP_RESTRICTED") {
                        if (!cancelled) {
                            setQuotaState(null);
                            setError(translateUI(language, "Tài khoản VIP chỉ dùng chatbot nghe nhạc.", "VIP accounts can only use the music chatbot."));
                        }
                        return;
                    }
                    if (result.error === "AI_CHAT_DISABLED") {
                        if (!cancelled) {
                            setQuotaState(null);
                            setError(translateUI(language, "Chức năng AI hiện đang tạm vô hiệu hoá.", "AI chat is currently disabled."));
                        }
                        return;
                    }
                    if (result.error === "MISSING_FIREBASE_SERVICE_ACCOUNT") {
                        if (!cancelled) {
                            setError(translateUI(language, "Thiếu FIREBASE_SERVICE_ACCOUNT_JSON trên máy chủ. Hãy cấu hình biến này rồi khởi động lại ứng dụng.", "FIREBASE_SERVICE_ACCOUNT_JSON is missing on the server. Configure it and restart the app."));
                        }
                        return;
                    }
                    if (!cancelled) {
                        setError(translateUI(language, "Không thể tải hạn mức AI.", "Could not load AI quota."));
                    }
                    return;
                }
                if (!cancelled) {
                    setQuotaState({ userId: user.uid, quota: result });
                    if (result.enabled === false) {
                        setError(translateUI(language, "Chức năng AI hiện đang tạm vô hiệu hoá.", "AI chat is currently disabled."));
                    }
                }
            } catch (quotaError) {
                if (!cancelled) {
                    console.error("Could not load AI chat quota:", quotaError);
                    setError(getRequestErrorMessage(
                        quotaError,
                        language,
                        translateUI(language, "Không thể tải hạn mức AI.", "Could not load AI quota.")
                    ));
                }
            }
        };
        void loadQuota();

        return () => {
            cancelled = true;
        };
    }, [isOpen, user, language]);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const text = message.trim();
        if (!text || !user || isSending) return;

        const userMessage: ChatMessage = { role: "user", text };
        const updatedMessages = [...messages, userMessage].slice(-40);
        const requestHistory = updatedMessages.slice(-12);
        while (
            requestHistory.length > 1
            && (
                requestHistory[0].role === "assistant"
                || requestHistory.reduce((total, item) => total + item.text.length, 0) > 12000
            )
        ) {
            requestHistory.shift();
        }
        setMessages(updatedMessages);
        setMessage("");
        setError("");
        setIsSending(true);

        try {
            const idToken = await user.getIdToken();
            const response = await fetch("/api/ai-chat", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${idToken}`,
                },
                body: JSON.stringify({ messages: requestHistory }),
            });
            const result = await readApiJson<ChatResponse>(response, language);

            if (!response.ok) {
                if (result.error === "AI_CHAT_DISABLED") {
                    setError(translateUI(language, "Chức năng AI hiện đang tạm vô hiệu hoá.", "AI chat is currently disabled."));
                    setQuotaState((current) => current
                        ? { ...current, quota: { ...current.quota, enabled: false } }
                        : current);
                    return;
                }
                if (result.error === "INSUFFICIENT_MONKOINS" && typeof result.balance === "number") {
                    const balance = result.balance;
                    setQuotaState((current) => current && current.userId === user.uid
                        ? { ...current, quota: { ...current.quota, snowyCoins: balance } }
                        : current);
                    setError(translateUI(language, "Bạn đã dùng hết lượt miễn phí tháng này. Mỗi câu tiếp theo cần {__AI_UI_0__} Monkoins; hiện bạn có {__AI_UI_1__}.", "You have used this month's free questions. Each extra question costs {__AI_UI_0__} Monkoins; your balance is {__AI_UI_1__}.", [(result.required || 100), (balance)], [(result.required || 100), (balance)]));
                    return;
                }
                const errorMessage = result.error === "MISSING_GEMINI_API_KEY" || result.error === "MISSING_FIREBASE_SERVICE_ACCOUNT"
                    ? (translateUI(language, "AI chưa được cấu hình đầy đủ trên máy chủ.", "AI is not fully configured on the server."))
                    : result.error === "AUTH_REQUIRED"
                        ? (translateUI(language, "Phiên đăng nhập hết hạn. Hãy đăng nhập lại.", "Your session expired. Please sign in again."))
                        : (translateUI(language, "AI chưa trả lời được lúc này. Vui lòng thử lại.", "The AI could not respond. Please try again."));
                setError(errorMessage);
                return;
            }
            const reply = result.reply;
            if (typeof reply !== "string" || !reply.trim()) {
                throw new Error(translateUI(language, "AI trả về câu trả lời không hợp lệ.", "The AI returned an invalid response."));
            }

            const assistantMessage: ChatMessage = { role: "assistant", text: reply };
            setMessages((current) => [...current, assistantMessage].slice(-40));
            if (result.quota) {
                setQuotaState({ userId: user.uid, quota: result.quota });
                if (result.quota.chargedCoins && result.quota.chargedCoins > 0) {
                    await refreshUserData();
                }
            }
        } catch (requestError) {
            console.error("AI chat request failed:", requestError);
            setError(getRequestErrorMessage(
                requestError,
                language,
                translateUI(language, "Không thể gửi câu hỏi.", "Could not send your question.")
            ));
        } finally {
            setIsSending(false);
        }
    };

    return (
        <div className="fixed bottom-24 right-6 z-50 flex flex-col items-end">
            <AnimatePresence>
                {isOpen && (
                    <motion.section
                        initial={{ opacity: 0, y: 16, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 16, scale: 0.97 }}
                        transition={{ duration: 0.18 }}
                        aria-label={translateUI(language, "Chat với AI", "AI chat")}
                        className="mb-4 flex h-[min(580px,calc(100vh-150px))] w-[380px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-2xl border-2 border-[rgba(var(--border),0.3)] bg-[rgb(var(--card))] shadow-[0_6px_0_rgba(var(--shadow-rgb),0.14),0_20px_44px_rgba(var(--shadow-rgb),0.24)]"
                    >
                        <div className="flex items-center justify-between border-b-2 border-[rgba(var(--border),0.26)] bg-violet-700 p-4 text-white">
                            <div className="flex items-center gap-3">
                                <span className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-white/70 bg-white/15">
                                    <LustioMascot className="h-11 w-11" mood="curious" />
                                </span>
                                <div>
                                    <h2 className="font-bold">{translateUI(language, "Hỏi đáp cùng AI", "Ask AI")}</h2>
                                    <p className="text-xs text-white/80">{translateUI(language, "Trợ lý học tập", "Study assistant")}</p>
                                </div>
                            </div>
                            <Button variant="ghost" size="icon" aria-label={translateUI(language, "Đóng chat AI", "Close AI chat")} onClick={() => setIsOpen(false)} className="h-8 w-8 rounded-full p-0 text-white hover:bg-white/20">
                                <X className="h-5 w-5" />
                            </Button>
                        </div>

                        {user && (
                            <div className="border-b border-zinc-200 bg-violet-50 px-4 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-violet-950/30 dark:text-zinc-300">
                                {quota
                                    ? quota.accessType === "vip"
                                        ? translateUI(language, "Tài khoản VIP chỉ dùng chatbot nghe nhạc.", "VIP accounts can only use the music chatbot.")
                                        : quota.accessType === "disabled"
                                            ? translateUI(language, "Chức năng AI đang tạm vô hiệu hoá.", "AI chat is currently disabled.")
                                            : quota.accessType === "unlimited" || quota.unlimited
                                            ? translateUI(language, "SVIP/Admin: Sử dụng AI không giới hạn.", "SVIP/Admin: Unlimited AI access.")
                                        : `${translateUI(language, "Lượt miễn phí tháng này", "Free this month")}: ${quota.freeRemaining}/${quota.freeMonthlyLimit} · ${quota.snowyCoins} Monkoins · ${quota.costPerQuestion} Monkoins/${translateUI(language, "câu thêm", "extra question")}`
                                    : (translateUI(language, "Đang tải hạn mức...", "Loading quota..."))}
                            </div>
                        )}

                        {authLoading ? (
                            <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">Loading...</div>
                        ) : !user ? (
                            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                                <LustioMascot className="h-24 w-24" mood="curious" />
                                <p className="text-sm text-zinc-600 dark:text-zinc-300">
                                    {translateUI(language, "Đăng nhập để trò chuyện với AI.", "Sign in to chat with AI.")}
                                </p>
                                <Button onClick={() => void login()}>{translateUI(language, "Đăng nhập Google", "Sign in with Google")}</Button>
                            </div>
                        ) : (
                            <>
                                <div className="flex-1 space-y-3 overflow-y-auto bg-zinc-50 p-4 dark:bg-zinc-950">
                                    {messages.map((item, index) => (
                                        <div key={`${index}-${item.role}`} className={`flex ${item.role === "user" ? "justify-end" : "justify-start"}`}>
                                            <p className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${item.role === "user" ? "rounded-br-sm bg-violet-600 text-white" : "rounded-bl-sm border border-zinc-200 bg-white text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"}`}>
                                                {item.text}
                                            </p>
                                        </div>
                                    ))}
                                    {isSending && (
                                        <p className="w-fit rounded-2xl rounded-bl-sm border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800">
                                            {translateUI(language, "AI đang trả lời...", "AI is thinking...")}
                                        </p>
                                    )}
                                    <div ref={messagesEndRef} />
                                </div>

                                {error && <p role="alert" className="border-t border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200">{error}</p>}

                                <form onSubmit={handleSubmit} className="flex gap-2 border-t border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                                    <Input
                                        value={message}
                                        onChange={(event) => setMessage(event.target.value)}
                                        maxLength={2500}
                                        placeholder={translateUI(language, "Nhập câu hỏi của bạn...", "Ask your question...")}
                                        aria-label={translateUI(language, "Câu hỏi cho AI", "Question for AI")}
                                        className="min-w-0 rounded-full bg-zinc-100 dark:bg-zinc-800"
                                        disabled={isSending || quota?.enabled === false}
                                    />
                                    <Button type="submit" size="icon" aria-label={translateUI(language, "Gửi câu hỏi", "Send question")} disabled={!message.trim() || isSending || quota?.enabled === false} className="h-11 w-11 shrink-0 rounded-full bg-violet-600 text-white hover:bg-violet-700">
                                        <Send className="h-4 w-4" />
                                    </Button>
                                </form>
                            </>
                        )}
                    </motion.section>
                )}
            </AnimatePresence>

            <motion.button
                type="button"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setIsOpen((open) => !open)}
                aria-label={isOpen
                    ? translateUI(language, "Đóng chat AI", "Close AI chat")
                    : translateUI(language, "Mở chat AI", "Open AI chat")}
                aria-expanded={isOpen}
                className="floating-fab flex h-16 w-16 items-center justify-center overflow-hidden bg-violet-700 p-1 text-white hover:bg-violet-600"
            >
                {isOpen ? <X className="h-6 w-6" /> : <LustioMascot className="h-14 w-14" mood="curious" />}
            </motion.button>
        </div>
    );
}
