"use client";

import React, { useMemo, useState } from "react";
import {
    Bar,
    BarChart,
    Cell,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { BookOpen, Clock3 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import type { HourlyTrafficPoint, SystemStats } from "@/services/adminService";
import type { MonkoinPaymentRevenueStats } from "@/services/monkoinService";
import { translateUI } from "@/i18n/aiTranslation";

interface HorizonDetailRowProps {
    language: string;
    stats: SystemStats;
    paymentRevenueStats: MonkoinPaymentRevenueStats;
}

const PIE_COLORS = ["#4318FF", "#6AD2FF", "#F59E0B", "#10B981", "#EC4899"];

export function HorizonDetailRow({
    language,
    stats,
    paymentRevenueStats,
}: HorizonDetailRowProps) {
    const [pieMode, setPieMode] = useState<"users" | "revenue" | "visibility">("users");

    const peakSlot = useMemo(() => {
        if (!stats.hourlyTraffic.length) return { slot: "—", attempts: 0 };
        return stats.hourlyTraffic.reduce((best, cur) => (cur.attempts > best.attempts ? cur : best), stats.hourlyTraffic[0]);
    }, [stats.hourlyTraffic]);

    const pieSlices = useMemo(() => {
        if (pieMode === "revenue") {
            return [
                { name: "VIP", value: paymentRevenueStats.vip.revenue, label: `${paymentRevenueStats.vip.count} đơn` },
                { name: "SVIP", value: paymentRevenueStats.svip.revenue, label: `${paymentRevenueStats.svip.count} đơn` },
                { name: "Monkoins", value: paymentRevenueStats.monkoins.revenue, label: `${paymentRevenueStats.monkoins.count} đơn` },
            ];
        }
        if (pieMode === "visibility") {
            return [
                { name: translateUI(language, "Công khai", "Public"), value: stats.publicQuizzes, label: "Public" },
                { name: translateUI(language, "Riêng tư", "Private"), value: stats.privateQuizzes, label: "Private" },
            ];
        }
        return [
            { name: "User", value: stats.roleBreakdown.user, label: "Free" },
            { name: "VIP", value: stats.roleBreakdown.vip, label: "VIP" },
            { name: "SVIP", value: stats.roleBreakdown.svip, label: "SVIP" },
            { name: "Admin", value: stats.roleBreakdown.admin, label: "Admin" },
        ];
    }, [pieMode, paymentRevenueStats, stats.publicQuizzes, stats.privateQuizzes, stats.roleBreakdown, language]);

    const pieTotal = pieSlices.reduce((s, item) => s + item.value, 0);
    const nonZeroPie = pieTotal > 0 ? pieSlices.filter(s => s.value > 0) : [{ name: "Empty", value: 1, label: "0" }];

    const maxQuizAttempts = Math.max(1, ...stats.topQuizzes.map(q => q.attempts));

    return (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {/* Horizon CheckTable equivalent: Top Quizzes */}
            <Card className="rounded-[24px] border border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))] shadow-sm">
                <CardContent className="p-5 sm:p-6">
                    <div className="mb-4 flex items-center justify-between">
                        <div>
                            <p className="text-[11px] font-black uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-400">
                                TOP QUIZZES
                            </p>
                            <h3 className="text-lg font-black text-[rgb(var(--foreground))]">
                                {translateUI(language, "Bài Quiz nổi bật nhất", "Most Attempted Quizzes")}
                            </h3>
                        </div>
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-300">
                            <BookOpen className="h-5 w-5" />
                        </div>
                    </div>

                    {stats.topQuizzes.length === 0 ? (
                        <p className="rounded-2xl bg-[rgb(var(--muted))]/30 p-6 text-center text-sm text-[rgb(var(--muted-foreground))]">
                            {translateUI(language, "Chưa có lượt làm bài nào.", "No quiz attempts yet.")}
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-[rgba(var(--border),0.16)] text-[11px] font-black uppercase tracking-wider text-[rgb(var(--muted-foreground))]">
                                    <tr>
                                        <th className="pb-2.5 pr-3">Tên bài Quiz</th>
                                        <th className="pb-2.5 px-2">{translateUI(language, "Môn học", "Subject")}</th>
                                        <th className="pb-2.5 px-2 text-right">{translateUI(language, "Số câu hỏi", "Questions")}</th>
                                        <th className="pb-2.5 pl-3 text-right">{translateUI(language, "Lượt làm", "Attempts")}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[rgba(var(--border),0.12)]">
                                    {stats.topQuizzes.map((quiz, idx) => {
                                        const pct = Math.round((quiz.attempts / maxQuizAttempts) * 100);
                                        return (
                                            <tr key={`${quiz.name}-${idx}`} className="group">
                                                <td className="py-3 pr-3">
                                                    <div className="flex items-center gap-2.5">
                                                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[rgb(var(--muted))]/50 text-xs font-black">
                                                            {idx + 1}
                                                        </span>
                                                        <div className="min-w-0 flex-1">
                                                            <p className="font-bold leading-snug text-[rgb(var(--foreground))]">
                                                                {quiz.name}
                                                            </p>
                                                            <div className="mt-1.5 h-1.5 w-32 overflow-hidden rounded-full bg-[rgb(var(--muted))]/50">
                                                                <div
                                                                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400"
                                                                    style={{ width: `${pct}%` }}
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="py-3 px-2">
                                                    <span className="rounded-lg bg-sky-500/12 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                                                        {quiz.subject || "Khác"}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-2 text-right font-semibold text-[rgb(var(--muted-foreground))]">
                                                    {quiz.questionsCount ?? "—"}
                                                </td>
                                                <td className="py-3 pl-3 text-right font-black text-emerald-600 dark:text-emerald-400">
                                                    {quiz.attempts}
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

            {/* Right 2-column sub-grid: Hourly Traffic + Pie Chart Card */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {/* Horizon DailyTraffic equivalent */}
                <Card className="rounded-[24px] border border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))] shadow-sm">
                    <CardContent className="flex h-full flex-col justify-between p-5">
                        <div className="flex items-start justify-between gap-2">
                            <div>
                                <p className="text-xs font-bold text-[rgb(var(--muted-foreground))]">
                                    {translateUI(language, "Khung giờ cao điểm", "Hourly Traffic")}
                                </p>
                                <p className="mt-1 text-2xl font-black text-[rgb(var(--foreground))]">
                                    {peakSlot.slot}
                                    <span className="ml-1.5 text-xs font-bold text-[rgb(var(--muted-foreground))]">
                                        ({peakSlot.attempts} {translateUI(language, "lượt", "runs")})
                                    </span>
                                </p>
                            </div>
                            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-300">
                                <Clock3 className="h-4 w-4" />
                            </span>
                        </div>

                        <div className="mt-4 h-[210px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={stats.hourlyTraffic as HourlyTrafficPoint[]} margin={{ top: 6, right: 4, left: -24, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="trafficBarGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="#4318FF" stopOpacity={0.95} />
                                            <stop offset="100%" stopColor="#868CFF" stopOpacity={0.35} />
                                        </linearGradient>
                                    </defs>
                                    <XAxis dataKey="slot" tick={{ fontSize: 10 }} stroke="rgba(148,163,184,0.7)" />
                                    <YAxis tick={{ fontSize: 10 }} stroke="rgba(148,163,184,0.7)" />
                                    <Tooltip
                                        contentStyle={{
                                            borderRadius: 12,
                                            border: "1px solid rgba(148,163,184,0.25)",
                                            backgroundColor: "rgb(var(--card))",
                                            color: "rgb(var(--foreground))",
                                            fontSize: 12,
                                        }}
                                    />
                                    <Bar dataKey="attempts" name={translateUI(language, "Lượt làm", "Attempts")} fill="url(#trafficBarGrad)" radius={[8, 8, 0, 0]} maxBarSize={22} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </CardContent>
                </Card>

                {/* Horizon PieChartCard equivalent */}
                <Card className="rounded-[24px] border border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))] shadow-sm">
                    <CardContent className="flex h-full flex-col justify-between p-5">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="text-base font-black text-[rgb(var(--foreground))]">
                                {translateUI(language, "Biểu đồ tỷ trọng", "Breakdown")}
                            </h3>
                            <select
                                aria-label="Pie breakdown mode"
                                value={pieMode}
                                onChange={e => setPieMode(e.target.value as "users" | "revenue" | "visibility")}
                                className="rounded-xl border border-[rgba(var(--border),0.18)] bg-[rgb(var(--muted))]/35 px-2.5 py-1 text-xs font-bold text-[rgb(var(--foreground))] outline-none"
                            >
                                <option value="users">{translateUI(language, "Người dùng", "Users")}</option>
                                <option value="revenue">{translateUI(language, "Doanh thu", "Revenue")}</option>
                                <option value="visibility">{translateUI(language, "Quiz", "Quizzes")}</option>
                            </select>
                        </div>

                        <div className="h-[165px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={nonZeroPie}
                                        dataKey="value"
                                        nameKey="name"
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={42}
                                        outerRadius={68}
                                        paddingAngle={3}
                                    >
                                        {nonZeroPie.map((entry, idx) => (
                                            <Cell
                                                key={`${entry.name}-${idx}`}
                                                fill={pieTotal > 0 ? PIE_COLORS[idx % PIE_COLORS.length] : "rgba(148,163,184,0.25)"}
                                            />
                                        ))}
                                    </Pie>
                                    <Tooltip
                                        formatter={(value) =>
                                            pieMode === "revenue"
                                                ? `${Number(value || 0).toLocaleString("vi-VN")}đ`
                                                : Number(value || 0).toLocaleString("vi-VN")
                                        }
                                        contentStyle={{
                                            borderRadius: 12,
                                            border: "1px solid rgba(148,163,184,0.25)",
                                            backgroundColor: "rgb(var(--card))",
                                            color: "rgb(var(--foreground))",
                                            fontSize: 12,
                                        }}
                                    />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>

                        {/* Horizon signature bottom legend strip */}
                        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[rgba(var(--border),0.14)] bg-[rgb(var(--muted))]/25 p-3">
                            {pieSlices.slice(0, 4).map((slice, idx) => {
                                const pct = pieTotal > 0 ? Math.round((slice.value / pieTotal) * 100) : 0;
                                return (
                                    <div key={slice.name} className="flex items-center justify-between gap-1 text-xs">
                                        <span className="flex items-center gap-1.5 truncate text-[rgb(var(--muted-foreground))]">
                                            <span
                                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                                style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                                            />
                                            <span className="truncate font-semibold">{slice.name}</span>
                                        </span>
                                        <span className="font-black text-[rgb(var(--foreground))]">{pct}%</span>
                                    </div>
                                );
                            })}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
