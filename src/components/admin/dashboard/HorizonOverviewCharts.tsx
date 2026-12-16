"use client";

import React, { useMemo, useState } from "react";
import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    CartesianGrid,
    Legend,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { Calendar, TrendingUp, BarChart2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import type { DailyActivityPoint, SubjectStatPoint } from "@/services/adminService";
import type { MonkoinPaymentRequest, MonkoinPaymentRevenueStats } from "@/services/monkoinService";
import { translateUI } from "@/i18n/aiTranslation";

interface HorizonOverviewChartsProps {
    language: string;
    activity30Days: DailyActivityPoint[];
    subjectStats: SubjectStatPoint[];
    paymentRequests: MonkoinPaymentRequest[];
    paymentRevenueStats: MonkoinPaymentRevenueStats;
    totalResults: number;
    avgScorePercent: number;
}

export function HorizonOverviewCharts({
    language,
    activity30Days,
    subjectStats,
    paymentRequests,
    paymentRevenueStats,
    totalResults,
    avgScorePercent,
}: HorizonOverviewChartsProps) {
    const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(14);
    const [lineMode, setLineMode] = useState<"learning" | "revenue">("learning");
    const [barMode, setBarMode] = useState<"subjects" | "revenue">("subjects");

    const learningData = useMemo(() => {
        return activity30Days.slice(-rangeDays);
    }, [activity30Days, rangeDays]);

    const revenueSeries = useMemo(() => {
        const now = new Date();
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const days = Array.from({ length: rangeDays }, (_, idx) => {
            const d = new Date(startOfDay);
            d.setDate(d.getDate() - (rangeDays - 1 - idx));
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
            return {
                dateKey: key,
                label: `${d.getDate()}/${d.getMonth() + 1}`,
                approvedRevenue: 0,
                pendingRevenue: 0,
            };
        });

        const map = new Map(days.map(d => [d.dateKey, d]));
        paymentRequests.forEach(req => {
            const dt = new Date(req.createdAt);
            if (!Number.isFinite(dt.getTime())) return;
            const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
            const bucket = map.get(key);
            if (!bucket) return;
            if (req.status === "approved") bucket.approvedRevenue += req.amount;
            else if (req.status === "pending" || req.status === "processing") bucket.pendingRevenue += req.amount;
        });

        return days;
    }, [paymentRequests, rangeDays]);

    const revenueByPackageBar = useMemo(() => ([
        {
            name: "VIP",
            revenue: Math.round(paymentRevenueStats.vip.revenue / 1000),
            count: paymentRevenueStats.vip.count,
        },
        {
            name: "SVIP",
            revenue: Math.round(paymentRevenueStats.svip.revenue / 1000),
            count: paymentRevenueStats.svip.count,
        },
        {
            name: "Monkoins",
            revenue: Math.round(paymentRevenueStats.monkoins.revenue / 1000),
            count: paymentRevenueStats.monkoins.count,
        },
    ]), [paymentRevenueStats]);

    const rangeAttempts = learningData.reduce((s, d) => s + d.attempts, 0);

    return (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Horizon TotalSpent-style Line/Area Chart */}
            <Card className="rounded-[24px] border border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))] shadow-sm">
                <CardContent className="p-5 sm:p-6">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setRangeDays(prev => (prev === 7 ? 14 : prev === 14 ? 30 : 7))}
                                className="inline-flex items-center gap-2 rounded-xl border border-[rgba(var(--border),0.18)] bg-[rgb(var(--muted))]/40 px-3 py-1.5 text-xs font-bold text-[rgb(var(--muted-foreground))] transition hover:bg-[rgb(var(--muted))]/70"
                            >
                                <Calendar className="h-3.5 w-3.5" />
                                {rangeDays} {translateUI(language, "ngày qua", "days")}
                            </button>
                            <div className="inline-flex rounded-xl border border-[rgba(var(--border),0.18)] bg-[rgb(var(--muted))]/30 p-0.5 text-xs font-bold">
                                <button
                                    type="button"
                                    onClick={() => setLineMode("learning")}
                                    className={`rounded-lg px-2.5 py-1 transition ${lineMode === "learning" ? "bg-[rgb(var(--primary))] text-[rgb(var(--primary-foreground))]" : "text-[rgb(var(--muted-foreground))]"}`}
                                >
                                    {translateUI(language, "Học tập", "Learning")}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setLineMode("revenue")}
                                    className={`rounded-lg px-2.5 py-1 transition ${lineMode === "revenue" ? "bg-[rgb(var(--primary))] text-[rgb(var(--primary-foreground))]" : "text-[rgb(var(--muted-foreground))]"}`}
                                >
                                    {translateUI(language, "Doanh thu", "Revenue")}
                                </button>
                            </div>
                        </div>

                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-300">
                            <TrendingUp className="h-5 w-5" />
                        </div>
                    </div>

                    <div className="flex flex-col gap-5 sm:flex-row sm:items-stretch">
                        <div className="flex shrink-0 flex-col justify-between sm:w-52">
                            <div>
                                <p className="text-2xl font-black tracking-tight text-[rgb(var(--foreground))] sm:text-3xl">
                                    {lineMode === "learning"
                                        ? rangeAttempts.toLocaleString("vi-VN")
                                        : `${paymentRevenueStats.totalRevenue.toLocaleString("vi-VN")}đ`}
                                </p>
                                <p className="mt-1 text-xs font-semibold text-[rgb(var(--muted-foreground))]">
                                    {lineMode === "learning"
                                        ? translateUI(language, `Lượt làm trong ${rangeDays} ngày qua`, `Attempts in last ${rangeDays} days`)
                                        : translateUI(language, "Tổng doanh thu đã duyệt", "Total Approved Revenue")}
                                </p>
                            </div>
                            <div className="mt-3 space-y-2 rounded-2xl border border-[rgba(var(--border),0.16)] bg-[rgb(var(--muted))]/25 p-3.5">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="text-[rgb(var(--muted-foreground))]">
                                        {lineMode === "learning" ? translateUI(language, "Điểm trung bình", "Average Score") : translateUI(language, "Đơn đã duyệt", "Approved Orders")}
                                    </span>
                                    <span className="font-black text-emerald-600 dark:text-emerald-400">
                                        {lineMode === "learning" ? `${avgScorePercent}%` : `${paymentRevenueStats.approvedCount} đơn`}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="text-[rgb(var(--muted-foreground))]">
                                        {lineMode === "learning" ? translateUI(language, "Tổng toàn thời gian", "All-time Attempts") : translateUI(language, "Tổng yêu cầu", "Total Requests")}
                                    </span>
                                    <span className="font-black text-[rgb(var(--foreground))]">
                                        {lineMode === "learning" ? totalResults.toLocaleString("vi-VN") : paymentRequests.length}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="h-[240px] min-w-0 flex-1">
                            <ResponsiveContainer width="100%" height="100%">
                                {lineMode === "learning" ? (
                                    <AreaChart data={learningData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                                        <defs>
                                            <linearGradient id="attemptsGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#4318FF" stopOpacity={0.35} />
                                                <stop offset="95%" stopColor="#4318FF" stopOpacity={0} />
                                            </linearGradient>
                                            <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#39B8FF" stopOpacity={0.3} />
                                                <stop offset="95%" stopColor="#39B8FF" stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                                        <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="rgba(148,163,184,0.7)" />
                                        <YAxis tick={{ fontSize: 11 }} stroke="rgba(148,163,184,0.7)" />
                                        <Tooltip
                                            contentStyle={{
                                                borderRadius: 14,
                                                border: "1px solid rgba(148,163,184,0.25)",
                                                backgroundColor: "rgb(var(--card))",
                                                color: "rgb(var(--foreground))",
                                                fontSize: 12,
                                            }}
                                        />
                                        <Legend wrapperStyle={{ fontSize: 12 }} />
                                        <Area
                                            type="monotone"
                                            dataKey="attempts"
                                            name={translateUI(language, "Lượt làm bài", "Attempts")}
                                            stroke="#4318FF"
                                            strokeWidth={3}
                                            fillOpacity={1}
                                            fill="url(#attemptsGrad)"
                                        />
                                        <Area
                                            type="monotone"
                                            dataKey="avgScore"
                                            name={translateUI(language, "Điểm TB (%)", "Avg Score (%)")}
                                            stroke="#39B8FF"
                                            strokeWidth={2.5}
                                            fillOpacity={1}
                                            fill="url(#scoreGrad)"
                                        />
                                    </AreaChart>
                                ) : (
                                    <AreaChart data={revenueSeries} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                                        <defs>
                                            <linearGradient id="revApprovedGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                                                <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                                            </linearGradient>
                                            <linearGradient id="revPendingGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.25} />
                                                <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                                        <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="rgba(148,163,184,0.7)" />
                                        <YAxis tick={{ fontSize: 11 }} stroke="rgba(148,163,184,0.7)" />
                                        <Tooltip
                                            formatter={(value) => `${Number(value || 0).toLocaleString("vi-VN")}đ`}
                                            contentStyle={{
                                                borderRadius: 14,
                                                border: "1px solid rgba(148,163,184,0.25)",
                                                backgroundColor: "rgb(var(--card))",
                                                color: "rgb(var(--foreground))",
                                                fontSize: 12,
                                            }}
                                        />
                                        <Legend wrapperStyle={{ fontSize: 12 }} />
                                        <Area
                                            type="monotone"
                                            dataKey="approvedRevenue"
                                            name={translateUI(language, "Đã duyệt", "Approved")}
                                            stroke="#10b981"
                                            strokeWidth={3}
                                            fill="url(#revApprovedGrad)"
                                        />
                                        <Area
                                            type="monotone"
                                            dataKey="pendingRevenue"
                                            name={translateUI(language, "Chờ duyệt", "Pending")}
                                            stroke="#f59e0b"
                                            strokeWidth={2.5}
                                            fill="url(#revPendingGrad)"
                                        />
                                    </AreaChart>
                                )}
                            </ResponsiveContainer>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Horizon WeeklyRevenue-style Column/Bar Chart */}
            <Card className="rounded-[24px] border border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))] shadow-sm">
                <CardContent className="p-5 sm:p-6">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <p className="text-[11px] font-black uppercase tracking-[0.16em] text-violet-600 dark:text-violet-400">
                                {barMode === "subjects" ? "SUBJECT ANALYTICS" : "REVENUE BY PACKAGE"}
                            </p>
                            <h3 className="text-lg font-black text-[rgb(var(--foreground))]">
                                {barMode === "subjects"
                                    ? translateUI(language, "Thống kê theo Môn học", "Subject Performance")
                                    : translateUI(language, "Doanh thu theo Gói (nghìn đ)", "Revenue by Package (K VND)")}
                            </h3>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="inline-flex rounded-xl border border-[rgba(var(--border),0.18)] bg-[rgb(var(--muted))]/30 p-0.5 text-xs font-bold">
                                <button
                                    type="button"
                                    onClick={() => setBarMode("subjects")}
                                    className={`rounded-lg px-2.5 py-1 transition ${barMode === "subjects" ? "bg-[rgb(var(--primary))] text-[rgb(var(--primary-foreground))]" : "text-[rgb(var(--muted-foreground))]"}`}
                                >
                                    {translateUI(language, "Môn học", "Subjects")}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setBarMode("revenue")}
                                    className={`rounded-lg px-2.5 py-1 transition ${barMode === "revenue" ? "bg-[rgb(var(--primary))] text-[rgb(var(--primary-foreground))]" : "text-[rgb(var(--muted-foreground))]"}`}
                                >
                                    {translateUI(language, "Gói nạp", "Packages")}
                                </button>
                            </div>
                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-300">
                                <BarChart2 className="h-5 w-5" />
                            </div>
                        </div>
                    </div>

                    <div className="h-[260px] w-full">
                        {barMode === "subjects" && subjectStats.length === 0 ? (
                            <div className="flex h-full items-center justify-center text-sm text-[rgb(var(--muted-foreground))]">
                                {translateUI(language, "Chưa có dữ liệu môn học.", "No subject data yet.")}
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                {barMode === "subjects" ? (
                                    <BarChart data={subjectStats} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                                        <XAxis dataKey="subject" tick={{ fontSize: 11 }} stroke="rgba(148,163,184,0.7)" />
                                        <YAxis tick={{ fontSize: 11 }} stroke="rgba(148,163,184,0.7)" />
                                        <Tooltip
                                            contentStyle={{
                                                borderRadius: 14,
                                                border: "1px solid rgba(148,163,184,0.25)",
                                                backgroundColor: "rgb(var(--card))",
                                                color: "rgb(var(--foreground))",
                                                fontSize: 12,
                                            }}
                                        />
                                        <Legend wrapperStyle={{ fontSize: 12 }} />
                                        <Bar
                                            dataKey="attempts"
                                            name={translateUI(language, "Lượt làm", "Attempts")}
                                            fill="#5E37FF"
                                            radius={[8, 8, 0, 0]}
                                            maxBarSize={28}
                                        />
                                        <Bar
                                            dataKey="quizzes"
                                            name={translateUI(language, "Số Quiz", "Quizzes")}
                                            fill="#6AD2FF"
                                            radius={[8, 8, 0, 0]}
                                            maxBarSize={28}
                                        />
                                    </BarChart>
                                ) : (
                                    <BarChart data={revenueByPackageBar} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                                        <XAxis dataKey="name" tick={{ fontSize: 12 }} stroke="rgba(148,163,184,0.7)" />
                                        <YAxis tick={{ fontSize: 11 }} stroke="rgba(148,163,184,0.7)" />
                                        <Tooltip
                                            contentStyle={{
                                                borderRadius: 14,
                                                border: "1px solid rgba(148,163,184,0.25)",
                                                backgroundColor: "rgb(var(--card))",
                                                color: "rgb(var(--foreground))",
                                                fontSize: 12,
                                            }}
                                        />
                                        <Legend wrapperStyle={{ fontSize: 12 }} />
                                        <Bar
                                            dataKey="revenue"
                                            name={translateUI(language, "Doanh thu (K đ)", "Revenue (K VND)")}
                                            fill="#8b5cf6"
                                            radius={[10, 10, 0, 0]}
                                            maxBarSize={44}
                                        />
                                        <Bar
                                            dataKey="count"
                                            name={translateUI(language, "Số giao dịch", "Orders")}
                                            fill="#f59e0b"
                                            radius={[10, 10, 0, 0]}
                                            maxBarSize={44}
                                        />
                                    </BarChart>
                                )}
                            </ResponsiveContainer>
                        )}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
