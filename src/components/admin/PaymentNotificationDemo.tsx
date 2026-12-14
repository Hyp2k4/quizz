"use client";

import { FormEvent, useEffect, useState } from "react";
import { BellRing, FlaskConical, Send, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { translateUI } from "@/i18n/aiTranslation";
import type { UserProfile } from "@/services/adminService";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import {
    isMonkoinTopUpPackageId,
    MONKOIN_TOP_UP_PACKAGES,
    type MonkoinTopUpPackageId,
} from "@/lib/monkoinShop";

interface PaymentDemoResponse {
    success?: boolean;
    notificationId?: string;
    reference?: string;
    error?: string;
}

export function PaymentNotificationDemo({ users }: { users: UserProfile[] }) {
    const { user } = useAuth();
    const { language } = useLanguage();
    const [recipientUserId, setRecipientUserId] = useState("");
    const [packageId, setPackageId] = useState<MonkoinTopUpPackageId>("popular");
    const [sending, setSending] = useState(false);
    const [lastReference, setLastReference] = useState("");

    useEffect(() => {
        if (!recipientUserId && users.length > 0) setRecipientUserId(users[0].uid);
    }, [recipientUserId, users]);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!user || !recipientUserId || sending) return;

        setSending(true);
        try {
            const token = await user.getIdToken();
            const response = await fetch("/api/admin/payment-demo", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ recipientUserId, packageId }),
                cache: "no-store",
            });
            const result = await response.json() as PaymentDemoResponse;
            if (!response.ok || !result.success || !result.reference) {
                throw new Error(result.error || "PAYMENT_DEMO_FAILED");
            }

            setLastReference(result.reference);
            toast.success(translateUI(
                language,
                "Đã gửi thông báo demo vào hộp thư của người dùng.",
                "Demo notification sent to the user's inbox."
            ));
        } catch (error) {
            console.error("Could not send payment demo notification:", error);
            toast.error(translateUI(
                language,
                "Không thể gửi thông báo demo. Hãy thử lại.",
                "Could not send the demo notification. Please try again."
            ));
        } finally {
            setSending(false);
        }
    };

    return (
        <Card className="overflow-hidden border-sky-200/70 dark:border-sky-900/50">
            <CardContent className="space-y-6 p-5 sm:p-7">
                <header className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
                        <FlaskConical className="h-6 w-6" />
                    </div>
                    <div>
                        <h2 className="text-xl font-black">
                            {translateUI(language, "Demo tin nhắn xác nhận thanh toán", "Payment confirmation message demo")}
                        </h2>
                        <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">
                            {translateUI(language, "Mô phỏng bước gửi thông báo sau khi xác nhận chuyển khoản.", "Simulate the notification sent after a transfer is confirmed.")}
                        </p>
                    </div>
                </header>

                <div className="flex items-start gap-3 rounded-2xl border border-amber-300/70 bg-amber-50/80 p-4 text-sm leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/25 dark:text-amber-200">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
                    <p>
                        {translateUI(
                            language,
                            "Chế độ demo: chỉ gửi thông báo có nhãn DEMO, không xác nhận giao dịch thật và không cộng Monkoins.",
                            "Demo only: sends a DEMO-labelled notification; it does not verify a real transfer or credit Monkoins."
                        )}
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
                    <label className="space-y-2 text-sm font-bold">
                        <span>{translateUI(language, "Người nhận thông báo", "Notification recipient")}</span>
                        <Select
                            value={recipientUserId}
                            onChange={event => setRecipientUserId(event.target.value)}
                            required
                            disabled={users.length === 0 || sending}
                        >
                            {users.length === 0 ? (
                                <option value="">{translateUI(language, "Chưa có người dùng", "No users available")}</option>
                            ) : users.map(item => (
                                <option key={item.uid} value={item.uid}>
                                    {item.displayName || item.email || item.uid} {item.email ? `(${item.email})` : ""}
                                </option>
                            ))}
                        </Select>
                    </label>

                    <label className="space-y-2 text-sm font-bold">
                        <span>{translateUI(language, "Gói nạp mô phỏng", "Simulated top-up package")}</span>
                        <Select
                            value={packageId}
                            onChange={event => {
                                if (isMonkoinTopUpPackageId(event.target.value)) {
                                    setPackageId(event.target.value);
                                }
                            }}
                            disabled={sending}
                        >
                            {MONKOIN_TOP_UP_PACKAGES.map(item => (
                                <option key={item.id} value={item.id}>
                                    {item.price.toLocaleString("vi-VN")}đ · {item.coins.toLocaleString("vi-VN")} Monkoins
                                </option>
                            ))}
                        </Select>
                    </label>

                    <div className="flex flex-col justify-between gap-3 md:col-span-2 sm:flex-row sm:items-center">
                        <p className="flex items-center gap-2 text-xs text-[rgb(var(--muted-foreground))]">
                            <BellRing className="h-4 w-4" />
                            {translateUI(language, "Người nhận xem tin trong chuông thông báo.", "The recipient can see it in the notification bell.")}
                        </p>
                        <Button type="submit" disabled={!recipientUserId || sending} className="gap-2 rounded-xl">
                            <Send className="h-4 w-4" />
                            {sending
                                ? translateUI(language, "Đang gửi...", "Sending...")
                                : translateUI(language, "Gửi tin nhắn demo", "Send demo message")}
                        </Button>
                    </div>
                </form>

                {lastReference && (
                    <p aria-live="polite" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-200">
                        {translateUI(language, "Đã gửi thành công. Mã tham chiếu demo:", "Sent successfully. Demo reference:")}{" "}
                        <span className="font-mono">{lastReference}</span>
                    </p>
                )}
            </CardContent>
        </Card>
    );
}
