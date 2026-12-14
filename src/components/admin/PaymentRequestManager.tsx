"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, Clock3, Coins, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";
import { translateUI } from "@/i18n/aiTranslation";
import {
    getMonkoinPaymentRequestsForAdmin,
    MonkoinPaymentRequest,
    reviewMonkoinPaymentRequest,
} from "@/services/monkoinService";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";

function statusStyle(status: MonkoinPaymentRequest["status"]) {
    if (status === "approved") return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300";
    if (status === "rejected") return "bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300";
    if (status === "processing") return "bg-violet-100 text-violet-800 dark:bg-violet-950/40 dark:text-violet-300";
    return "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300";
}

export function PaymentRequestManager() {
    const { language } = useLanguage();
    const [requests, setRequests] = useState<MonkoinPaymentRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeRequestId, setActiveRequestId] = useState<string | null>(null);

    const loadRequests = useCallback(async () => {
        setLoading(true);
        try {
            setRequests(await getMonkoinPaymentRequestsForAdmin());
        } catch (error) {
            console.error("Could not load Monkoins payment requests:", error);
            toast.error(translateUI(language, "Không thể tải yêu cầu thanh toán.", "Could not load payment requests."));
        } finally {
            setLoading(false);
        }
    }, [language]);

    useEffect(() => {
        void loadRequests();
    }, [loadRequests]);

    const reviewRequest = async (item: MonkoinPaymentRequest, decision: "approve" | "reject") => {
        const confirmed = decision === "approve"
            ? window.confirm(item.tier
                ? translateUI(
                    language,
                    `Bạn đã đối soát thành công ${item.amount.toLocaleString("vi-VN")}đ và muốn kích hoạt ${item.tier.toUpperCase()} trong ${item.durationDays} ngày cho khách này?`,
                    `Have you verified the ${item.amount.toLocaleString("vi-VN")}đ transfer and want to activate ${item.tier.toUpperCase()} for ${item.durationDays} days?`
                )
                : translateUI(
                language,
                `Bạn đã đối soát thành công ${item.amount.toLocaleString("vi-VN")}đ và muốn tạo voucher ${item.coins.toLocaleString("vi-VN")} Monkoins cho khách này?`,
                `Have you verified the ${item.amount.toLocaleString("vi-VN")}đ transfer and want to issue a ${item.coins.toLocaleString("vi-VN")} Monkoins voucher?`
                ))
            : window.confirm(translateUI(
                language,
                "Từ chối yêu cầu thanh toán này?",
                "Reject this payment request?"
            ));
        if (!confirmed || activeRequestId) return;

        setActiveRequestId(item.id);
        try {
            const result = await reviewMonkoinPaymentRequest(item.id, decision);
            setRequests(current => current.map(request => request.id === item.id
                ? { ...request, status: result.status, promoCode: result.promoCode }
                : request));
            toast.success(decision === "approve"
                ? translateUI(language, "Đã duyệt và tạo voucher cho khách.", "Payment approved and voucher created.")
                : translateUI(language, "Đã từ chối yêu cầu.", "Payment request rejected."));
        } catch (error) {
            console.error("Could not review Monkoins payment request:", error);
            toast.error(translateUI(language, "Không thể xử lý yêu cầu. Hãy tải lại và thử lại.", "Could not process the request. Refresh and try again."));
        } finally {
            setActiveRequestId(null);
        }
    };

    const sortedRequests = [...requests].sort((left, right) => {
        const rank = (status: MonkoinPaymentRequest["status"]) => status === "pending" ? 0 : status === "processing" ? 1 : 2;
        return rank(left.status) - rank(right.status)
            || new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
    });

    return (
        <section className="space-y-5">
            <header className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h2 className="text-2xl font-black">
                        {translateUI(language, "Yêu cầu thanh toán", "Payment requests")}
                    </h2>
                    <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">
                        {translateUI(language, "Đối soát giao dịch trong ngân hàng trước khi duyệt và phát hành voucher.", "Verify each transfer in your bank before approving and issuing a voucher.")}
                    </p>
                </div>
                <Button type="button" variant="outline" onClick={() => void loadRequests()} disabled={loading} className="gap-2">
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    {translateUI(language, "Tải lại", "Refresh")}
                </Button>
            </header>

            <div className="flex items-start gap-3 rounded-2xl border border-amber-300/70 bg-amber-50/80 p-4 text-sm leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/25 dark:text-amber-200">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
                <p>
                    {translateUI(language, "Khách hàng tự gửi yêu cầu, không đồng nghĩa đã thanh toán. Chỉ duyệt sau khi kiểm tra tiền thực nhận và đúng nội dung chuyển khoản.", "A customer-submitted request is not proof of payment. Approve only after verifying the funds and transfer reference in your bank.")}
                </p>
            </div>

            {loading && requests.length === 0 ? (
                <Card><CardContent className="p-8 text-center text-sm text-[rgb(var(--muted-foreground))]">{translateUI(language, "Đang tải yêu cầu...", "Loading requests...")}</CardContent></Card>
            ) : sortedRequests.length === 0 ? (
                <Card><CardContent className="p-8 text-center text-sm text-[rgb(var(--muted-foreground))]">{translateUI(language, "Chưa có yêu cầu thanh toán nào.", "There are no payment requests yet.")}</CardContent></Card>
            ) : (
                <div className="space-y-3">
                    {sortedRequests.map(item => (
                        <Card key={item.id} className="overflow-hidden">
                            <CardContent className="flex flex-col gap-5 p-5 lg:flex-row lg:items-center lg:justify-between">
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h3 className="font-black">{item.userName || item.userEmail || item.userId}</h3>
                                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${statusStyle(item.status)}`}>
                                            {item.status === "pending"
                                                ? translateUI(language, "Chờ duyệt", "Pending")
                                                : item.status === "processing"
                                                    ? translateUI(language, "Đang xử lý", "Processing")
                                                    : item.status === "approved"
                                                        ? translateUI(language, "Đã duyệt", "Approved")
                                                        : translateUI(language, "Đã từ chối", "Rejected")}
                                        </span>
                                    </div>
                                    <p className="mt-1 truncate text-xs text-[rgb(var(--muted-foreground))]">
                                        {item.userEmail} · {new Date(item.createdAt).toLocaleString(language === "vi" ? "vi-VN" : "en-US")}
                                    </p>
                                    <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                                        <p><span className="text-[rgb(var(--muted-foreground))]">{translateUI(language, "Đã báo chuyển", "Reported transfer")}: </span><strong>{item.amount.toLocaleString("vi-VN")}đ</strong></p>
                                        {item.tier ? (
                                            <p className="flex items-center gap-1.5"><BadgeCheck className="h-4 w-4 text-sky-500" /><strong>{item.tier.toUpperCase()} · {item.durationDays} ngày</strong></p>
                                        ) : (
                                            <p className="flex items-center gap-1.5"><Coins className="h-4 w-4 text-amber-500" /><strong>{item.coins.toLocaleString("vi-VN")} Monkoins</strong></p>
                                        )}
                                        <p className="font-mono text-xs"><span className="font-sans text-[rgb(var(--muted-foreground))]">{translateUI(language, "Nội dung", "Reference")}: </span>{item.transferReference}</p>
                                        <p className="flex items-center gap-1.5 text-xs text-[rgb(var(--muted-foreground))]"><Clock3 className="h-3.5 w-3.5" />{item.packageId}</p>
                                    </div>
                                    {item.promoCode && (
                                        <p className="mt-3 inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                                            <BadgeCheck className="h-4 w-4" />
                                            Voucher: <span className="font-mono">{item.promoCode}</span>
                                        </p>
                                    )}
                                </div>

                                {(item.status === "pending" || item.status === "processing") && (
                                    <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                                        <Button
                                            type="button"
                                            disabled={activeRequestId !== null}
                                            onClick={() => void reviewRequest(item, "approve")}
                                            className="gap-2 rounded-xl"
                                        >
                                            <BadgeCheck className="h-4 w-4" />
                                            {item.status === "processing"
                                                ? translateUI(language, "Tiếp tục tạo voucher", "Finish voucher")
                                                : translateUI(language, "Duyệt & tạo voucher", "Approve & issue voucher")}
                                        </Button>
                                        {item.status === "pending" && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                disabled={activeRequestId !== null}
                                                onClick={() => void reviewRequest(item, "reject")}
                                                className="gap-2 rounded-xl"
                                            >
                                                <XCircle className="h-4 w-4" />
                                                {translateUI(language, "Từ chối", "Reject")}
                                            </Button>
                                        )}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}
        </section>
    );
}
