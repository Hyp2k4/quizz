"use client";

import React from "react";
import {
    AlertTriangle,
    CheckCircle2,
    Clock,
    Crown,
    GraduationCap,
    Medal,
    Star,
    Target,
    Timer,
    Trophy,
    XCircle,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import type { SystemStats } from "@/services/adminService";
import type { MonkoinPaymentRequest } from "@/services/monkoinService";
import { translateUI } from "@/i18n/aiTranslation";

interface HorizonBottomRowProps {
    language: string;
    stats: SystemStats;
    paymentRequests: MonkoinPaymentRequest[];
    totalPaymentRequests: number;
    paymentStatsError: string;
    rankingPeriod: "day" | "month" | "year";
    setRankingPeriod: (period: "day" | "month" | "year") => void;
    averageApprovedRating: number;
    approvedRatingsCount: number;
    pendingRatingsCount: number;
    onOpenTab: (tab: "payment-requests" | "reviews") => void;
}

export function HorizonBottomRow({
    language,
    stats,
    paymentRequests,
    totalPaymentRequests,
    paymentStatsError,
    rankingPeriod,
    setRankingPeriod,
    averageApprovedRating,
    approvedRatingsCount,
    pendingRatingsCount,
    onOpenTab,
}: HorizonBottomRowProps) {
    const hardWorkers = rankingPeriod === "day"
        ? stats.topDay
        : rankingPeriod === "month"
            ? stats.topMonth
            : stats.topYear;

    return (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {/* Horizon ComplexTable equivalent: Recent Payment Requests */}
            <Card className="rounded-[24px] border border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))] shadow-sm">
                <CardContent className="p-5 sm:p-6">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <p className="text-[11px] font-black uppercase tracking-[0.16em] text-violet-600 dark:text-violet-400">
                                PAYMENT TRANSACTIONS
                            </p>
                            <h3 className="text-lg font-black text-[rgb(var(--foreground))]">
                                {translateUI(language, "Giao dịch thanh toán gần đây", "Recent Payment Requests")}
                            </h3>
                            <p className="text-xs text-[rgb(var(--muted-foreground))]">
                                {translateUI(
                                    language,
                                    `Hiển thị ${paymentRequests.length} / ${totalPaymentRequests} giao dịch`,
                                    `Showing ${paymentRequests.length} of ${totalPaymentRequests} requests`
                                )}
                            </p>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => onOpenTab("payment-requests")}>
                            {translateUI(language, "Xem tất cả", "View all")}
                        </Button>
                    </div>

                    {paymentStatsError && (
                        <p role="alert" className="mb-4 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                            {paymentStatsError}
                        </p>
                    )}

                    {paymentRequests.length === 0 ? (
                        <p className="rounded-2xl bg-[rgb(var(--muted))]/30 p-6 text-center text-sm text-[rgb(var(--muted-foreground))]">
                            {translateUI(language, "Chưa có giao dịch nào.", "No transactions yet.")}
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[540px] text-left text-sm">
                                <thead className="border-b border-[rgba(var(--border),0.16)] text-[11px] font-black uppercase tracking-wider text-[rgb(var(--muted-foreground))]">
                                    <tr>
                                        <th className="pb-2.5 pr-3">{translateUI(language, "Người mua", "Buyer")}</th>
                                        <th className="pb-2.5 px-2">{translateUI(language, "Gói", "Package")}</th>
                                        <th className="pb-2.5 px-2">{translateUI(language, "Trạng thái", "Status")}</th>
                                        <th className="pb-2.5 pl-2 text-right">{translateUI(language, "Số tiền", "Amount")}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[rgba(var(--border),0.12)]">
                                    {paymentRequests.slice(0, 6).map(item => {
                                        const tier = item.tier || (item.packageId.startsWith("svip-") ? "svip" : item.packageId.startsWith("vip-") ? "vip" : undefined);
                                        return (
                                            <tr key={item.id}>
                                                <td className="py-3 pr-3">
                                                    <p className="font-bold text-[rgb(var(--foreground))]">{item.userName}</p>
                                                    <p className="break-all text-xs text-[rgb(var(--muted-foreground))]">{item.userEmail}</p>
                                                </td>
                                                <td className="py-3 px-2">
                                                    <p className="text-xs font-bold text-[rgb(var(--foreground))]">
                                                        {tier ? `${tier.toUpperCase()} · ${item.durationDays || "—"} ngày` : `${item.coins.toLocaleString("vi-VN")} Monkoins`}
                                                    </p>
                                                    {item.promoCode && (
                                                        <span className="mt-0.5 inline-block rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                                            {item.promoCode}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="py-3 px-2">
                                                    <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                                                        {item.status === "approved" ? (
                                                            <>
                                                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                                                                <span className="text-emerald-600 dark:text-emerald-400">Đã duyệt</span>
                                                            </>
                                                        ) : item.status === "rejected" ? (
                                                            <>
                                                                <XCircle className="h-4 w-4 text-rose-500" />
                                                                <span className="text-rose-600 dark:text-rose-400">Từ chối</span>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Clock className="h-4 w-4 text-amber-500" />
                                                                <span className="text-amber-600 dark:text-amber-400">Chờ duyệt</span>
                                                            </>
                                                        )}
                                                    </span>
                                                </td>
                                                <td className="py-3 pl-2 text-right font-black text-[rgb(var(--foreground))]">
                                                    {item.amount.toLocaleString("vi-VN")}đ
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Right 2-column sub-grid: Hard Workers + Monkey Quizzes Ecosystem Health */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {/* Signature Monkey Quizzes: Hard Workers Leaderboard */}
                <Card className="retro-panel rounded-[24px] border border-[rgba(var(--border),0.22)] bg-[rgb(var(--card))] shadow-sm">
                    <CardContent className="p-5">
                        <div className="mb-3 flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-black uppercase tracking-[0.16em] text-amber-600 dark:text-amber-400">
                                    HARD WORKERS
                                </p>
                                <h3 className="text-base font-black text-[rgb(var(--foreground))]">
                                    {translateUI(language, "Ong chăm chỉ nhất", "Top Learners")}
                                </h3>
                            </div>
                            <Trophy className="h-5 w-5 text-amber-500" />
                        </div>

                        <div className="mb-3 grid grid-cols-3 gap-1.5 rounded-xl bg-[rgb(var(--muted))]/35 p-1">
                            {(["day", "month", "year"] as const).map(period => (
                                <button
                                    key={period}
                                    type="button"
                                    onClick={() => setRankingPeriod(period)}
                                    className={`rounded-lg py-1 text-xs font-black transition ${
                                        rankingPeriod === period
                                            ? "bg-[rgb(var(--primary))] text-[rgb(var(--primary-foreground))] shadow-sm"
                                            : "text-[rgb(var(--muted-foreground))]"
                                    }`}
                                >
                                    {period === "day" ? "Ngày" : period === "month" ? "Tháng" : "Năm"}
                                </button>
                            ))}
                        </div>

                        {hardWorkers.length === 0 ? (
                            <p className="py-8 text-center text-xs text-[rgb(var(--muted-foreground))]">
                                {translateUI(language, "Chưa có dữ liệu kỳ này.", "No attempts in this period.")}
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {hardWorkers.map((person, index) => (
                                    <div
                                        key={`${person.name}-${index}`}
                                        className="flex items-center gap-2.5 rounded-2xl border border-[rgba(var(--border),0.16)] bg-[rgb(var(--background))]/50 px-3 py-2"
                                    >
                                        <span
                                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                                                index === 0
                                                    ? "bg-amber-400/20 text-amber-600 dark:text-amber-300"
                                                    : index === 1
                                                        ? "bg-zinc-400/20 text-zinc-600 dark:text-zinc-300"
                                                        : "bg-orange-400/20 text-orange-600 dark:text-orange-300"
                                            }`}
                                        >
                                            {index === 0 ? <Crown className="h-4 w-4" /> : index === 1 ? <Medal className="h-4 w-4" /> : index + 1}
                                        </span>
                                        <span className="min-w-0 flex-1 truncate text-xs font-bold text-[rgb(var(--foreground))]">
                                            {person.name}
                                        </span>
                                        <span className="shrink-0 text-xs font-black text-sky-600 dark:text-sky-400">
                                            {person.attempts} bài
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Signature Monkey Quizzes: Ecosystem Health & Quality */}
                <Card className="rounded-[24px] border border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))] shadow-sm">
                    <CardContent className="flex h-full flex-col justify-between p-5">
                        <div className="mb-3 flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-black uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
                                    ECOSYSTEM HEALTH
                                </p>
                                <h3 className="text-base font-black text-[rgb(var(--foreground))]">
                                    {translateUI(language, "Sức khỏe nền tảng", "Platform Health")}
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => onOpenTab("reviews")}
                                className="rounded-xl bg-amber-500/12 px-2.5 py-1 text-xs font-black text-amber-600 transition hover:bg-amber-500/20 dark:text-amber-300"
                            >
                                {averageApprovedRating.toFixed(1)} ★
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            <div className="rounded-2xl border border-[rgba(var(--border),0.14)] bg-[rgb(var(--muted))]/25 p-3">
                                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[rgb(var(--muted-foreground))]">
                                    <Target className="h-3.5 w-3.5 text-emerald-500" />
                                    {translateUI(language, "Độ chính xác", "Avg Accuracy")}
                                </div>
                                <p className="mt-1 text-xl font-black text-[rgb(var(--foreground))]">{stats.avgScorePercent}%</p>
                            </div>
                            <div className="rounded-2xl border border-[rgba(var(--border),0.14)] bg-[rgb(var(--muted))]/25 p-3">
                                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[rgb(var(--muted-foreground))]">
                                    <Timer className="h-3.5 w-3.5 text-sky-500" />
                                    {translateUI(language, "Thời gian trung bình", "Average Time")}
                                </div>
                                <p className="mt-1 text-xl font-black text-[rgb(var(--foreground))]">{stats.avgTimeMinutes} phút</p>
                            </div>
                            <div className="rounded-2xl border border-[rgba(var(--border),0.14)] bg-[rgb(var(--muted))]/25 p-3">
                                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[rgb(var(--muted-foreground))]">
                                    <GraduationCap className="h-3.5 w-3.5 text-violet-500" />
                                    {translateUI(language, "Lớp học & Thi thử", "Classes & Exams")}
                                </div>
                                <p className="mt-1 text-sm font-black text-[rgb(var(--foreground))]">
                                    {stats.totalClassrooms} lớp · {stats.totalMockExams} bài thi
                                </p>
                            </div>
                            <div className="rounded-2xl border border-[rgba(var(--border),0.14)] bg-[rgb(var(--muted))]/25 p-3">
                                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[rgb(var(--muted-foreground))]">
                                    <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
                                    {translateUI(language, "Báo lỗi câu hỏi", "Reports")}
                                </div>
                                <p className="mt-1 text-xl font-black text-[rgb(var(--foreground))]">{stats.pendingReports}</p>
                            </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between rounded-2xl border border-[rgba(var(--border),0.14)] bg-[rgb(var(--background))]/50 px-3 py-2 text-xs">
                            <span className="flex items-center gap-1.5 font-bold text-[rgb(var(--muted-foreground))]">
                                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                                {approvedRatingsCount} {translateUI(language, "đánh giá duyệt", "approved")}
                            </span>
                            <span className="font-black text-amber-600 dark:text-amber-400">
                                {pendingRatingsCount} {translateUI(language, "chờ duyệt", "pending")}
                            </span>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
