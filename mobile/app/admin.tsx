import React, { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { collection, getDocs } from "firebase/firestore";
import { BarChart3, BookOpen, Crown, Shield, Trophy, Users } from "lucide-react-native";
import { useApp } from "../contexts/AppContext";
import { db } from "../lib/firebase";
import { ArcadeBadge, ArcadeButton, ArcadeCard, ArcadeHeader } from "../components/ArcadeUI";
import { MobileBarChart, MobileDonutChart, MobileLineChart } from "../components/MobileCharts";

interface AdminUserRow {
    id: string;
    displayName?: string;
    email?: string;
    role?: string;
}

export default function MobileAdminScreen() {
    const { tokens, tr, isAdmin } = useApp();
    const [loading, setLoading] = useState(true);
    const [users, setUsers] = useState<AdminUserRow[]>([]);
    const [quizCount, setQuizCount] = useState(0);
    const [attemptCount, setAttemptCount] = useState(0);
    const [dailyChart, setDailyChart] = useState<Array<{ label: string; value: number }>>([]);
    const [roleSlices, setRoleSlices] = useState<Array<{ label: string; value: number; color: string }>>([]);
    const [topWorkers, setTopWorkers] = useState<Array<{ name: string; attempts: number }>>([]);

    const loadAdminData = async () => {
        setLoading(true);
        try {
            const [uSnap, qSnap, rSnap] = await Promise.all([
                getDocs(collection(db, "users")),
                getDocs(collection(db, "quizzes")),
                getDocs(collection(db, "quiz_results")),
            ]);

            const uList = uSnap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<AdminUserRow, "id">) }));
            setUsers(uList);
            setQuizCount(qSnap.size);
            setAttemptCount(rSnap.size);

            const roles = { user: 0, vip: 0, svip: 0, admin: 0 };
            uList.forEach(u => {
                const r = u.role || "user";
                if (r === "admin") roles.admin += 1;
                else if (r === "svip") roles.svip += 1;
                else if (r === "vip") roles.vip += 1;
                else roles.user += 1;
            });
            setRoleSlices([
                { label: "User", value: roles.user, color: "#4318FF" },
                { label: "VIP", value: roles.vip, color: "#0ea5e9" },
                { label: "SVIP", value: roles.svip, color: "#8b5cf6" },
                { label: "Admin", value: roles.admin, color: "#ef4444" },
            ]);

            const workerMap = new Map<string, { name: string; attempts: number }>();
            const now = new Date();
            const dayMap = Array.from({ length: 7 }, (_, i) => {
                const d = new Date(now);
                d.setDate(d.getDate() - (6 - i));
                return {
                    key: `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`,
                    label: `${d.getDate()}/${d.getMonth() + 1}`,
                    value: 0,
                };
            });

            rSnap.docs.forEach(docSnap => {
                const data = docSnap.data();
                const name = (data.userName as string) || "Anonymous";
                const key = (data.userId as string) || name;
                const cur = workerMap.get(key) || { name, attempts: 0 };
                cur.attempts += 1;
                workerMap.set(key, cur);

                const created = data.createdAt?.toDate ? (data.createdAt.toDate() as Date) : null;
                if (created) {
                    const dk = `${created.getFullYear()}-${created.getMonth()}-${created.getDate()}`;
                    const slot = dayMap.find(x => x.key === dk);
                    if (slot) slot.value += 1;
                }
            });

            setDailyChart(dayMap.map(({ label, value }) => ({ label, value })));
            setTopWorkers([...workerMap.values()].sort((a, b) => b.attempts - a.attempts).slice(0, 5));
        } catch (err) {
            console.error("Admin load error:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (isAdmin) void loadAdminData();
        else setLoading(false);
    }, [isAdmin]);

    if (!isAdmin) {
        return (
            <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 24, backgroundColor: tokens.background }}>
                <Shield size={40} color="#ef4444" />
                <Text style={{ fontSize: 16, fontWeight: "900", color: tokens.foreground, marginTop: 12 }}>
                    {tr("Chỉ dành cho Quản trị viên", "Admin Access Required")}
                </Text>
            </View>
        );
    }

    if (loading) {
        return (
            <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: tokens.background }}>
                <ActivityIndicator size="large" color={tokens.primary} />
            </View>
        );
    }

    return (
        <ScrollView style={{ flex: 1, backgroundColor: tokens.background }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
            <ArcadeHeader
                eyebrow="HORIZON ADMIN MOBILE"
                title={tr("Bảng điều khiển Admin", "Admin Dashboard")}
                subtitle={tr("Theo dõi người dùng, quiz, lượt làm bài và biểu đồ hệ thống.", "Monitor users, quizzes, attempts, and system charts.")}
                rightSlot={<ArcadeButton title={tr("Tải lại", "Refresh")} variant="outline" onPress={() => void loadAdminData()} />}
            />

            {/* KPI Grid */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
                <ArcadeCard style={{ width: "48%", gap: 4 }}>
                    <Users size={18} color="#0ea5e9" />
                    <Text style={{ fontSize: 11, fontWeight: "800", color: tokens.mutedForeground }}>{tr("NGƯỜI DÙNG", "USERS")}</Text>
                    <Text style={{ fontSize: 24, fontWeight: "900", color: tokens.foreground }}>{users.length}</Text>
                </ArcadeCard>
                <ArcadeCard style={{ width: "48%", gap: 4 }}>
                    <BookOpen size={18} color="#10b981" />
                    <Text style={{ fontSize: 11, fontWeight: "800", color: tokens.mutedForeground }}>{tr("BÀI QUIZ", "QUIZZES")}</Text>
                    <Text style={{ fontSize: 24, fontWeight: "900", color: tokens.foreground }}>{quizCount}</Text>
                </ArcadeCard>
                <ArcadeCard style={{ width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <View>
                        <Text style={{ fontSize: 11, fontWeight: "800", color: tokens.mutedForeground }}>{tr("TỔNG LƯỢT LÀM BÀI", "TOTAL ATTEMPTS")}</Text>
                        <Text style={{ fontSize: 28, fontWeight: "900", color: tokens.foreground }}>{attemptCount}</Text>
                    </View>
                    <BarChart3 size={30} color="#f59e0b" />
                </ArcadeCard>
            </View>

            {/* Line Chart */}
            <ArcadeCard style={{ marginBottom: 14, gap: 10 }}>
                <Text style={{ fontSize: 15, fontWeight: "900", color: tokens.foreground }}>
                    {tr("Xu hướng lượt làm bài (Biểu đồ đường)", "Attempt Trend (Line Chart)")}
                </Text>
                <MobileLineChart data={dailyChart} lineColor="#0ea5e9" />
            </ArcadeCard>

            {/* Bar Chart */}
            <ArcadeCard style={{ marginBottom: 14, gap: 10 }}>
                <Text style={{ fontSize: 15, fontWeight: "900", color: tokens.foreground }}>
                    {tr("Lượt làm bài 7 ngày (Biểu đồ cột)", "7-Day Attempts (Bar Chart)")}
                </Text>
                <MobileBarChart data={dailyChart} barColor="#4318FF" />
            </ArcadeCard>

            {/* Donut Chart */}
            <ArcadeCard style={{ marginBottom: 14, gap: 12 }}>
                <Text style={{ fontSize: 15, fontWeight: "900", color: tokens.foreground }}>
                    {tr("Phân bố vai trò người dùng (Biểu đồ tròn)", "User Role Breakdown (Donut Chart)")}
                </Text>
                <MobileDonutChart slices={roleSlices} />
            </ArcadeCard>

            {/* Hard Workers */}
            <ArcadeCard style={{ gap: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Trophy size={18} color="#f59e0b" />
                    <Text style={{ fontSize: 15, fontWeight: "900", color: tokens.foreground }}>
                        {tr("Ong chăm chỉ nhất", "Top Active Learners")}
                    </Text>
                </View>
                {topWorkers.map((w, idx) => (
                    <View
                        key={`${w.name}-${idx}`}
                        style={{
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "space-between",
                            paddingVertical: 8,
                            borderBottomWidth: idx < topWorkers.length - 1 ? 1 : 0,
                            borderBottomColor: tokens.muted,
                        }}
                    >
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                            {idx === 0 ? <Crown size={16} color="#f59e0b" /> : <ArcadeBadge label={`#${idx + 1}`} />}
                            <Text style={{ fontSize: 14, fontWeight: "800", color: tokens.foreground }}>{w.name}</Text>
                        </View>
                        <Text style={{ fontSize: 13, fontWeight: "900", color: tokens.primary }}>
                            {w.attempts} {tr("bài", "runs")}
                        </Text>
                    </View>
                ))}
            </ArcadeCard>
        </ScrollView>
    );
}
