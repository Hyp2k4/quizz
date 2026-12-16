"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useRouter } from "next/navigation";
import { MaintenanceModeControl } from "@/components/admin/MaintenanceModeControl";
import { AIChatManager } from "@/components/admin/AIChatManager";
import { AnnouncementManager } from "@/components/admin/AnnouncementManager";
import { MonkoinPromoCodeManager } from "@/components/admin/MonkoinPromoCodeManager";
import { PaymentNotificationDemo } from "@/components/admin/PaymentNotificationDemo";
import { PaymentRequestManager } from "@/components/admin/PaymentRequestManager";
import { MembershipPackageManager } from "@/components/admin/MembershipPackageManager";
import { getMonkoinPaymentStatsForAdmin, type MonkoinPaymentRequest, type MonkoinPaymentRevenueStats } from "@/services/monkoinService";
import {
    getAllUsers,
    getAllQuizzesAdmin,
    getSystemStats,
    updateUserRole,
    deleteUserAdmin,
    type SystemStats,
    type UserProfile,
} from "@/services/adminService";
import { HorizonWidget } from "@/components/admin/dashboard/HorizonWidget";
import { HorizonOverviewCharts } from "@/components/admin/dashboard/HorizonOverviewCharts";
import { HorizonDetailRow } from "@/components/admin/dashboard/HorizonDetailRow";
import { HorizonBottomRow } from "@/components/admin/dashboard/HorizonBottomRow";
import { deleteQuiz, QuizData } from "@/services/quizService";
import {
    AppRating,
    AppRatingStatus,
    getAppRatingsForAdmin,
    updateAppRatingStatus,
} from "@/services/appRatingService";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import {
    Users,
    BookOpen,
    BarChart3,
    Shield,
    ShieldAlert,
    Trash2,
    ExternalLink,
    Search,
    Filter,
    UserCircle,
    Trophy,
    Crown,
    Star,
    Coins,
    Bot,
    CreditCard,
    FileCheck2,
    PanelLeftClose,
    PanelLeftOpen,
    RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

export default function AdminDashboardPage() {
    const { user, isAdmin, loading: authLoading } = useAuth();
    const { t, language } = useLanguage();
    const router = useRouter();

    const [activeTab, setActiveTab] = useState<'stats' | 'users' | 'quizzes' | 'reviews' | 'monkoins' | 'membership-packages' | 'payment-requests' | 'payment-demo' | 'announcements' | 'ai'>('stats');
    const [stats, setStats] = useState<SystemStats | null>(null);
    const [users, setUsers] = useState<UserProfile[]>([]);
    const [quizzes, setQuizzes] = useState<QuizData[]>([]);
    const [appRatings, setAppRatings] = useState<AppRating[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [rankingPeriod, setRankingPeriod] = useState<'day' | 'month' | 'year'>('month');
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);
    const [paymentRequests, setPaymentRequests] = useState<MonkoinPaymentRequest[]>([]);
    const [paymentRevenueStats, setPaymentRevenueStats] = useState<MonkoinPaymentRevenueStats>({
        totalRevenue: 0,
        approvedCount: 0,
        vip: { revenue: 0, count: 0 },
        svip: { revenue: 0, count: 0 },
        monkoins: { revenue: 0, count: 0 },
    });
    const [totalPaymentRequests, setTotalPaymentRequests] = useState(0);
    const [paymentStatsError, setPaymentStatsError] = useState("");

    useEffect(() => {
        if (!authLoading && (!user || !isAdmin)) {
            router.push("/admin/login");
            return;
        }

        if (isAdmin) fetchData();
    }, [user, isAdmin, authLoading, router]);

    const fetchData = async () => {
        setLoading(true);
        try {
            const [u, q, ratings, paymentStats] = await Promise.all([
                getAllUsers(),
                getAllQuizzesAdmin(),
                getAppRatingsForAdmin(),
                getMonkoinPaymentStatsForAdmin().catch(error => {
                    console.error("Could not load payment statistics:", error);
                    setPaymentStatsError(error instanceof Error ? error.message : "Could not load revenue statistics.");
                    return null;
                }),
            ]);
            const s = await getSystemStats(u, q);
            setStats(s);
            setUsers(u);
            setQuizzes(q);
            setAppRatings(ratings);
            setPaymentRequests(paymentStats?.requests || []);
            if (paymentStats) {
                setPaymentStatsError("");
                setPaymentRevenueStats(paymentStats.summary);
                setTotalPaymentRequests(paymentStats.totalRequests);
            }

        } catch (error) {
            console.error("Error fetching admin data:", error);
            toast.error("Failed to load dashboard data");
        } finally {
            setLoading(false);
        }
    };

    const handleRoleUpdate = async (uid: string, newRole: 'user' | 'vip' | 'svip' | 'admin') => {
        try {
            await updateUserRole(uid, newRole);
            toast.success(`User role updated to ${newRole}`);
            fetchData();
        } catch (error) {
            toast.error("Failed to update role");
        }
    };

    const handleDeleteUser = async (uid: string) => {
        if (!confirm(t.admin.confirmDelete)) return;
        try {
            await deleteUserAdmin(uid);
            toast.success("User profile deleted from Firestore");
            fetchData();
        } catch (error) {
            toast.error("Failed to delete user");
        }
    };

    const handleDeleteQuiz = async (id: string) => {
        if (!confirm(t.admin.confirmDelete)) return;
        try {
            await deleteQuiz(id);
            toast.success("Quiz deleted");
            fetchData();
        } catch (error) {
            toast.error("Failed to delete quiz");
        }
    };

    const handleRatingModeration = async (userId: string, status: AppRatingStatus) => {
        try {
            await updateAppRatingStatus(userId, status);
            setAppRatings(await getAppRatingsForAdmin());
            toast.success(status === "approved" ? "Review approved" : "Review rejected");
        } catch (error) {
            console.error("Could not moderate app review:", error);
            toast.error("Could not update review status");
        }
    };

    const approvedRatings = appRatings.filter(item => item.status === "approved");
    const pendingRatings = appRatings.filter(item => item.status === "pending");
    const approvedRevenue = paymentRevenueStats.totalRevenue;
    const activeMembershipUsers = users.filter(item =>
        ((item.role === "vip" || item.role === "svip") || (item.role === "admin" && item.membershipTier))
        && (!item.membershipExpiresAt || (() => {
            const expiry = item.membershipExpiresAt?.toDate
                ? item.membershipExpiresAt.toDate()
                : new Date(item.membershipExpiresAt);
            return expiry.getTime() > Date.now();
        })())
    );
    const averageApprovedRating = approvedRatings.length
        ? approvedRatings.reduce((sum, item) => sum + item.rating, 0) / approvedRatings.length
        : 0;
    const approvedRatingDistribution = [5, 4, 3, 2, 1].map(rating => ({
        rating,
        count: approvedRatings.filter(item => item.rating === rating).length,
    }));

    const filteredUsers = users.filter(u =>
        u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.displayName.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const filteredQuizzes = quizzes.filter(q =>
        q.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        q.authorName?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    if (authLoading || !isAdmin) return <div className="min-h-screen pt-32 text-center">{t.common.loading}</div>;

    const pendingPaymentsCount = paymentRequests.filter(item => item.status === "pending" || item.status === "processing").length;

    const sidebarGroups = [
        {
            title: translateUI(language, "QUẢN LÝ CHÍNH", "CORE MANAGEMENT"),
            items: [
                { id: "stats" as const, label: t.admin.stats, Icon: BarChart3, badge: 0, dotColor: "bg-sky-500" },
                { id: "users" as const, label: t.admin.users, Icon: Users, badge: users.length, dotColor: "bg-indigo-500" },
                { id: "quizzes" as const, label: t.admin.quizzes, Icon: BookOpen, badge: quizzes.length, dotColor: "bg-emerald-500" },
                { id: "reviews" as const, label: translateUI(language, "Đánh giá", "Reviews"), Icon: Star, badge: pendingRatings.length, dotColor: "bg-amber-500" },
            ],
        },
        {
            title: translateUI(language, "DOANH THU & GÓI", "MONETIZATION"),
            items: [
                { id: "monkoins" as const, label: "Monkoins", Icon: Coins, badge: 0, dotColor: "bg-amber-400" },
                { id: "membership-packages" as const, label: translateUI(language, "Gói VIP / SVIP", "VIP / SVIP"), Icon: Crown, badge: activeMembershipUsers.length, dotColor: "bg-cyan-500" },
                { id: "payment-requests" as const, label: translateUI(language, "Yêu cầu thanh toán", "Payment requests"), Icon: FileCheck2, badge: pendingPaymentsCount, dotColor: "bg-violet-500" },
                { id: "payment-demo" as const, label: translateUI(language, "Demo thanh toán", "Payment demo"), Icon: CreditCard, badge: 0, dotColor: "bg-fuchsia-500" },
            ],
        },
        {
            title: translateUI(language, "HỆ THỐNG & AI", "SYSTEM & AI"),
            items: [
                { id: "ai" as const, label: translateUI(language, "Quản lý AI", "AI management"), Icon: Bot, badge: 0, dotColor: "bg-sky-400" },
                { id: "announcements" as const, label: translateUI(language, "Thông báo", "Announcements"), Icon: ShieldAlert, badge: 0, dotColor: "bg-rose-500" },
            ],
        },
    ];

    return (
        <div className="min-h-screen bg-[rgb(var(--background))] pb-20">
            {/* Backdrop on mobile when sidebar is expanded */}
            {!isSidebarCollapsed && (
                <div
                    className="fixed inset-0 top-16 z-30 bg-black/30 backdrop-blur-[1px] lg:hidden"
                    onClick={() => setIsSidebarCollapsed(true)}
                    aria-hidden="true"
                />
            )}

            {/* Left-edge docked Collapsible / Rail Sidebar */}
            <aside
                aria-label={translateUI(language, "Điều hướng quản trị", "Admin navigation")}
                className={`fixed bottom-0 left-0 top-16 z-40 flex flex-col border-r-2 border-[rgba(var(--border),0.16)] bg-[rgb(var(--card))] shadow-[4px_0_24px_rgba(var(--shadow-rgb),0.08)] transition-all duration-300 ${
                    isSidebarCollapsed ? "w-[68px]" : "w-[264px]"
                }`}
            >
                {/* Top profile / toggle row */}
                <div className={`flex items-center border-b border-[rgba(var(--border),0.12)] px-3 py-3.5 ${isSidebarCollapsed ? "justify-center" : "justify-between gap-2"}`}>
                    {!isSidebarCollapsed && (
                        <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-xs font-black text-white shadow-sm">
                                {(user?.displayName || "AD").slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                                <p className="truncate text-sm font-black text-[rgb(var(--foreground))]">
                                    {user?.displayName || "Admin"}
                                </p>
                                <p className="text-[11px] font-semibold text-[rgb(var(--muted-foreground))]">
                                    Administrator
                                </p>
                            </div>
                        </div>
                    )}
                    <button
                        type="button"
                        onClick={() => setIsSidebarCollapsed(prev => !prev)}
                        title={isSidebarCollapsed ? translateUI(language, "Mở rộng thanh bên", "Expand sidebar") : translateUI(language, "Thu gọn thanh bên", "Collapse sidebar")}
                        aria-label={isSidebarCollapsed ? translateUI(language, "Mở rộng thanh bên", "Expand sidebar") : translateUI(language, "Thu gọn thanh bên", "Collapse sidebar")}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[rgb(var(--muted-foreground))] transition hover:bg-[rgb(var(--muted))]/60 hover:text-[rgb(var(--foreground))]"
                    >
                        {isSidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
                    </button>
                </div>

                {/* Quick action button (like New Message slot in reference) */}
                <div className="px-2.5 py-3">
                    <button
                        type="button"
                        onClick={() => void fetchData()}
                        title={translateUI(language, "Làm mới dữ liệu", "Refresh data")}
                        className={`flex w-full items-center justify-center gap-2 rounded-xl border border-[rgba(var(--border),0.18)] bg-[rgb(var(--muted))]/45 py-2.5 text-xs font-black text-[rgb(var(--foreground))] transition hover:bg-[rgb(var(--muted))]/75 ${
                            isSidebarCollapsed ? "px-0" : "px-3"
                        }`}
                    >
                        <RefreshCw className={`h-4 w-4 shrink-0 ${loading ? "animate-spin text-sky-500" : ""}`} />
                        {!isSidebarCollapsed && <span>{translateUI(language, "Làm mới dữ liệu", "Refresh data")}</span>}
                    </button>
                </div>

                {/* Navigation groups */}
                <nav className="flex-1 space-y-4 overflow-y-auto px-2 pb-6">
                    {sidebarGroups.map(group => (
                        <div key={group.title} className="space-y-1">
                            {isSidebarCollapsed ? (
                                <div className="mx-auto my-2 h-px w-7 bg-[rgba(var(--border),0.2)]" />
                            ) : (
                                <p className="px-3 pb-1 pt-2 text-[10px] font-black uppercase tracking-[0.14em] text-[rgb(var(--muted-foreground))]">
                                    {group.title}
                                </p>
                            )}

                            {group.items.map(({ id, label, Icon, badge }) => {
                                const active = activeTab === id;
                                return (
                                    <button
                                        key={id}
                                        type="button"
                                        title={label}
                                        aria-label={label}
                                        onClick={() => {
                                            setActiveTab(id);
                                            if (window.innerWidth < 1024) setIsSidebarCollapsed(true);
                                        }}
                                        className={`relative flex w-full items-center rounded-xl py-2.5 text-left text-sm font-bold transition-all ${
                                            isSidebarCollapsed ? "justify-center px-2" : "justify-between gap-2.5 px-3"
                                        } ${
                                            active
                                                ? "bg-sky-500/12 text-sky-600 dark:bg-sky-400/15 dark:text-sky-300"
                                                : "text-[rgb(var(--muted-foreground))] hover:bg-[rgb(var(--muted))]/45 hover:text-[rgb(var(--foreground))]"
                                        }`}
                                    >
                                        {active && (
                                            <span className="absolute bottom-1.5 left-0 top-1.5 w-1 rounded-r-full bg-sky-500" />
                                        )}
                                        <span className="flex min-w-0 items-center gap-3">
                                            <span className="relative flex shrink-0">
                                                <Icon className="h-4 w-4" />
                                                {isSidebarCollapsed && badge > 0 && id === "payment-requests" && (
                                                    <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-sky-500" />
                                                )}
                                            </span>
                                            {!isSidebarCollapsed && <span className="leading-tight">{label}</span>}
                                        </span>
                                        {!isSidebarCollapsed && badge > 0 && (
                                            <span
                                                className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-black ${
                                                    active
                                                        ? "bg-sky-500 text-white"
                                                        : "bg-[rgb(var(--muted))]/70 text-[rgb(var(--foreground))]"
                                                }`}
                                            >
                                                {badge}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                </nav>
            </aside>

            <main
                className={`pt-8 px-4 sm:px-6 lg:px-8 max-w-[1440px] mx-auto animate-blur-reveal transition-all duration-300 ${
                    isSidebarCollapsed ? "pl-[84px] sm:pl-[92px]" : "pl-[84px] lg:pl-[288px]"
                }`}
            >
                {/* Header */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-6">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <div className="p-2 bg-red-500 text-white rounded-xl shadow-lg shadow-red-500/20">
                                <Shield className="h-6 w-6" />
                            </div>
                            <h1 className="text-3xl sm:text-4xl font-black tracking-tight">{t.admin.title}</h1>
                        </div>
                        <p className="text-[rgb(var(--muted-foreground))]">
                            {translateUI(language, 'Quản lý toàn bộ hệ thống và người dùng', 'Manage the entire system and users')}
                        </p>
                    </div>
                </div>

                <div className="min-w-0">
                    <MaintenanceModeControl />

                {/* Content */}
                {activeTab === 'ai' && (
                    <AIChatManager users={users} />
                )}
                {activeTab === 'announcements' && (
                    <AnnouncementManager />
                )}
                {activeTab === 'monkoins' && (
                    <MonkoinPromoCodeManager users={users} />
                )}
                {activeTab === 'membership-packages' && (
                    <MembershipPackageManager users={users} />
                )}
                {activeTab === 'payment-demo' && (
                    <PaymentNotificationDemo users={users} />
                )}
                {activeTab === 'payment-requests' && (
                    <PaymentRequestManager />
                )}

                {activeTab === 'stats' && stats && (
                    <div className="space-y-6">
                        {/* Row 1: Horizon 6-Widget KPI Grid (3 columns on desktop for full readability) */}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                            <HorizonWidget
                                icon={<Users className="h-6 w-6" />}
                                title={t.admin.totalUsers}
                                value={stats.totalUsers.toLocaleString("vi-VN")}
                                badge={stats.newUsersThisMonth > 0 ? `+${stats.newUsersThisMonth} tháng này` : undefined}
                                hint={translateUI(language, "Tài khoản đang hoạt động trên hệ thống", "Active accounts on platform")}
                                accentClass="bg-sky-500/12 text-sky-600 dark:text-sky-300"
                            />
                            <HorizonWidget
                                icon={<BookOpen className="h-6 w-6" />}
                                title={t.admin.totalQuizzes}
                                value={stats.totalQuizzes.toLocaleString("vi-VN")}
                                hint={`${stats.totalQuestions.toLocaleString("vi-VN")} ${translateUI(language, "câu hỏi", "questions")} · ${stats.publicQuizzes} công khai`}
                                accentClass="bg-emerald-500/12 text-emerald-600 dark:text-emerald-300"
                            />
                            <HorizonWidget
                                icon={<BarChart3 className="h-6 w-6" />}
                                title={t.admin.totalAttempts}
                                value={stats.totalResults.toLocaleString("vi-VN")}
                                badge={`Điểm trung bình ${stats.avgScorePercent}%`}
                                hint={`${stats.avgTimeMinutes} ${translateUI(language, "phút trung bình / lượt làm", "minutes average / attempt")}`}
                                accentClass="bg-amber-500/12 text-amber-600 dark:text-amber-300"
                            />
                            <HorizonWidget
                                icon={<Coins className="h-6 w-6" />}
                                title={translateUI(language, "Doanh thu đã duyệt", "Approved Revenue")}
                                value={`${approvedRevenue.toLocaleString("vi-VN")}đ`}
                                hint={`${paymentRevenueStats.approvedCount} ${translateUI(language, "giao dịch đã được xác nhận", "confirmed transactions")}`}
                                accentClass="bg-violet-500/12 text-violet-600 dark:text-violet-300"
                            />
                            <HorizonWidget
                                icon={<Crown className="h-6 w-6" />}
                                title={translateUI(language, "Thành viên VIP & SVIP", "VIP & SVIP Members")}
                                value={activeMembershipUsers.length}
                                hint={`${activeMembershipUsers.filter(item => (item.membershipTier || item.role) === "vip").length} thành viên VIP · ${activeMembershipUsers.filter(item => (item.membershipTier || item.role) === "svip").length} thành viên SVIP`}
                                accentClass="bg-cyan-500/12 text-cyan-600 dark:text-cyan-300"
                            />
                            <HorizonWidget
                                icon={<Trophy className="h-6 w-6" />}
                                title={translateUI(language, "Lớp học & Bài thi thử", "Classrooms & Mock Exams")}
                                value={`${stats.totalClassrooms} lớp · ${stats.totalMockExams} bài thi`}
                                hint={`${stats.pendingReports} ${translateUI(language, "báo lỗi câu hỏi chờ kiểm tra", "question reports pending")}`}
                                accentClass="bg-rose-500/12 text-rose-600 dark:text-rose-300"
                            />
                        </div>

                        {/* Row 2: Line/Area Chart + Column/Bar Chart */}
                        <HorizonOverviewCharts
                            language={language}
                            activity30Days={stats.activity30Days}
                            subjectStats={stats.subjectStats}
                            paymentRequests={paymentRequests}
                            paymentRevenueStats={paymentRevenueStats}
                            totalResults={stats.totalResults}
                            avgScorePercent={stats.avgScorePercent}
                        />

                        {/* Row 3: Top Quizzes Table + Hourly Traffic Bar Chart + Pie/Donut Breakdown */}
                        <HorizonDetailRow
                            language={language}
                            stats={stats}
                            paymentRevenueStats={paymentRevenueStats}
                        />

                        {/* Row 4: Recent Payments Complex Table + Hard Workers + Platform Health */}
                        <HorizonBottomRow
                            language={language}
                            stats={stats}
                            paymentRequests={paymentRequests}
                            totalPaymentRequests={totalPaymentRequests}
                            paymentStatsError={paymentStatsError}
                            rankingPeriod={rankingPeriod}
                            setRankingPeriod={setRankingPeriod}
                            averageApprovedRating={averageApprovedRating}
                            approvedRatingsCount={approvedRatings.length}
                            pendingRatingsCount={pendingRatings.length}
                            onOpenTab={(tab) => setActiveTab(tab)}
                        />
                    </div>
                )}

                {activeTab === 'reviews' && (
                    <section className="space-y-6">
                        <div className="grid gap-4 sm:grid-cols-3">
                            <Card>
                                <CardContent className="p-6">
                                    <p className="text-xs font-black uppercase tracking-wider text-[rgb(var(--muted-foreground))]">
                                        {translateUI(language, 'Đánh giá đã duyệt', 'Approved ratings')}
                                    </p>
                                    <p className="mt-2 text-4xl font-black">{approvedRatings.length}</p>
                                </CardContent>
                            </Card>
                            <Card>
                                <CardContent className="p-6">
                                    <p className="text-xs font-black uppercase tracking-wider text-[rgb(var(--muted-foreground))]">
                                        {translateUI(language, 'Điểm trung bình', 'Average rating')}
                                    </p>
                                    <p className="mt-2 flex items-center gap-2 text-4xl font-black">
                                        {averageApprovedRating.toFixed(1)}
                                        <Star className="h-6 w-6 fill-amber-400 text-amber-400" />
                                    </p>
                                </CardContent>
                            </Card>
                            <Card>
                                <CardContent className="p-6">
                                    <p className="text-xs font-black uppercase tracking-wider text-[rgb(var(--muted-foreground))]">
                                        {translateUI(language, 'Chờ duyệt', 'Pending approval')}
                                    </p>
                                    <p className="mt-2 text-4xl font-black text-amber-600">{pendingRatings.length}</p>
                                </CardContent>
                            </Card>
                        </div>

                        <Card>
                            <CardContent className="space-y-4 p-6">
                                <h2 className="text-lg font-black">
                                    {translateUI(language, 'Phân bố điểm đã duyệt', 'Approved rating distribution')}
                                </h2>
                                {approvedRatingDistribution.map(item => {
                                    const maxCount = Math.max(1, ...approvedRatingDistribution.map(rating => rating.count));
                                    return (
                                        <div key={item.rating} className="flex items-center gap-3 text-sm">
                                            <span className="w-10 font-bold">{item.rating} ★</span>
                                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[rgb(var(--border))]">
                                                <div
                                                    className="h-full rounded-full bg-amber-400"
                                                    style={{ width: `${(item.count / maxCount) * 100}%` }}
                                                />
                                            </div>
                                            <span className="w-8 text-right font-semibold">{item.count}</span>
                                        </div>
                                    );
                                })}
                            </CardContent>
                        </Card>

                        <div className="space-y-3">
                            <h2 className="text-lg font-black">
                                {translateUI(language, 'Review cần kiểm duyệt', 'Review moderation')}
                            </h2>
                            {appRatings.length === 0 ? (
                                <Card>
                                    <CardContent className="p-8 text-center text-sm text-[rgb(var(--muted-foreground))]">
                                        {translateUI(language, 'Chưa có đánh giá nào.', 'No ratings have been submitted yet.')}
                                    </CardContent>
                                </Card>
                            ) : appRatings.map(item => (
                                <Card key={item.userId}>
                                    <CardContent className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
                                        <div className="min-w-0 space-y-2">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-black">{item.userName || 'Anonymous'}</span>
                                                <span className="rounded-full bg-sky-100 px-2.5 py-1 text-[10px] font-black uppercase text-sky-700 dark:bg-sky-900/40 dark:text-sky-200">
                                                    {item.reviewType === 'quiz_creator'
                                                        ? translateUI(language, 'Người tạo quiz', 'Quiz creator')
                                                        : translateUI(language, 'Người học', 'Learner')}
                                                </span>
                                                <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase ${
                                                    item.status === 'approved'
                                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200'
                                                        : item.status === 'rejected'
                                                            ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-200'
                                                            : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-200'
                                                }`}>
                                                    {item.status === 'approved'
                                                        ? translateUI(language, 'Đã duyệt', 'Approved')
                                                        : item.status === 'rejected'
                                                            ? translateUI(language, 'Từ chối', 'Rejected')
                                                            : translateUI(language, 'Chờ duyệt', 'Pending')}
                                                </span>
                                            </div>
                                            <p className="flex items-center gap-1 text-amber-500">
                                                <Star className="h-4 w-4 fill-current" />
                                                <span className="font-black">{item.rating}/5</span>
                                            </p>
                                            <p className="break-words text-sm text-[rgb(var(--muted-foreground))]">
                                                {item.comment?.trim() || translateUI(language, 'Chỉ gửi điểm, không có nhận xét.', 'Rating only; no written comment.')}
                                            </p>
                                        </div>
                                        <div className="flex shrink-0 gap-2">
                                            {item.status !== 'approved' && (
                                                <Button size="sm" onClick={() => void handleRatingModeration(item.userId, 'approved')}>
                                                    {translateUI(language, 'Duyệt', 'Approve')}
                                                </Button>
                                            )}
                                            {item.status !== 'rejected' && (
                                                <Button size="sm" variant="outline" onClick={() => void handleRatingModeration(item.userId, 'rejected')}>
                                                    {translateUI(language, 'Từ chối', 'Reject')}
                                                </Button>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    </section>
                )}

                {(activeTab === 'users' || activeTab === 'quizzes') && (
                    <div className="bg-[rgb(var(--card))] rounded-[40px] border border-[rgb(var(--border))] shadow-xl overflow-hidden">
                        <div className="p-6 border-b border-[rgb(var(--border))] bg-zinc-50/50 dark:bg-zinc-800/50 flex flex-col md:flex-row justify-between items-center gap-4">
                            <div className="relative w-full md:w-96">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-zinc-400" />
                                <input
                                    type="text"
                                    placeholder={translateUI(language, 'Tìm kiếm nhanh...', 'Search everything...')}
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full pl-12 pr-4 py-3 bg-white dark:bg-zinc-900 border border-[rgb(var(--border))] rounded-2xl outline-none focus:ring-2 ring-sky-500/20 transition-all font-medium"
                                />
                            </div>
                            <Button variant="outline" className="rounded-xl gap-2 h-12 px-6">
                                <Filter className="h-4 w-4" /> {translateUI(language, 'Bộ lọc', 'Filters')}
                            </Button>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead className="bg-zinc-50/50 dark:bg-zinc-800/50 text-[rgb(var(--muted-foreground))] text-xs font-black uppercase tracking-widest">
                                    <tr>
                                        {activeTab === 'users' ? (
                                            <>
                                                <th className="px-8 py-5">User</th>
                                                <th className="px-8 py-5">Role</th>
                                                <th className="px-8 py-5">Joined</th>
                                                <th className="px-8 py-5 text-right">Actions</th>
                                            </>
                                        ) : (
                                            <>
                                                <th className="px-8 py-5">Quiz Title</th>
                                                <th className="px-8 py-5">Author</th>
                                                <th className="px-8 py-5">Questions</th>
                                                <th className="px-8 py-5 text-right">Actions</th>
                                            </>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[rgb(var(--border))]">
                                    {activeTab === 'users' ? (
                                        filteredUsers.length === 0 ? (
                                            <tr><td colSpan={4} className="px-8 py-20 text-center text-zinc-400">{t.admin.noUsers}</td></tr>
                                        ) : (
                                            filteredUsers.map(u => (
                                                <tr key={u.uid} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-800/30 transition-colors">
                                                    <td className="px-8 py-5">
                                                        <div className="flex items-center gap-4">
                                                            <div className="h-10 w-10 rounded-full overflow-hidden bg-zinc-100 dark:bg-zinc-800 border-2 border-white dark:border-zinc-700 shadow-sm">
                                                                {u.photoURL ? <img src={u.photoURL} alt={u.displayName} /> : <UserCircle className="h-full w-full p-2 text-zinc-400" />}
                                                            </div>
                                                            <div>
                                                                <div className="font-bold">{u.displayName}</div>
                                                                <div className="text-xs text-[rgb(var(--muted-foreground))]">{u.email}</div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-8 py-5">
                                                        <select
                                                            value={u.role}
                                                            onChange={event => void handleRoleUpdate(
                                                                u.uid,
                                                                event.target.value as 'user' | 'vip' | 'svip' | 'admin'
                                                            )}
                                                            className={`rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-wider outline-none ${
                                                                u.role === 'admin'
                                                                    ? 'border-red-200 bg-red-100 text-red-600'
                                                                    : u.role === 'svip'
                                                                        ? 'border-violet-200 bg-violet-100 text-violet-700'
                                                                        : u.role === 'vip'
                                                                            ? 'border-amber-200 bg-amber-100 text-amber-700'
                                                                            : 'border-zinc-200 bg-zinc-100 text-zinc-600'
                                                            }`}
                                                        >
                                                            <option value="user">User</option>
                                                            <option value="vip">VIP</option>
                                                            <option value="svip">SVIP</option>
                                                            <option value="admin">Admin</option>
                                                        </select>
                                                        {(u.role === 'vip' || u.role === 'svip') && u.membershipExpiresAt && (
                                                            <p className="mt-1.5 text-[11px] text-[rgb(var(--muted-foreground))]">
                                                                Còn {(() => {
                                                                    const expiry = u.membershipExpiresAt?.toDate
                                                                        ? u.membershipExpiresAt.toDate()
                                                                        : new Date(u.membershipExpiresAt);
                                                                    return Number.isFinite(expiry.getTime())
                                                                        ? `${Math.max(0, Math.ceil((expiry.getTime() - Date.now()) / 86400000))} ngày`
                                                                        : "không xác định";
                                                                })()}
                                                            </p>
                                                        )}
                                                    </td>
                                                    <td className="px-8 py-5 text-sm text-[rgb(var(--muted-foreground))] font-medium">
                                                        {u.createdAt?.toDate ? u.createdAt.toDate().toLocaleDateString() : 'N/A'}
                                                    </td>
                                                    <td className="px-8 py-5 text-right space-x-2">
                                                        <Button
                                                            size="icon"
                                                            variant="ghost"
                                                            onClick={() => handleDeleteUser(u.uid)}
                                                            className="rounded-xl text-red-500 hover:bg-red-50"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </td>
                                                </tr>
                                            ))
                                        )
                                    ) : (
                                        filteredQuizzes.length === 0 ? (
                                            <tr><td colSpan={4} className="px-8 py-20 text-center text-zinc-400">{t.admin.noQuizzes}</td></tr>
                                        ) : (
                                            filteredQuizzes.map(q => (
                                                <tr key={q.id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-800/30 transition-colors">
                                                    <td className="px-8 py-5">
                                                        <div className="font-bold">{q.title}</div>
                                                        <div className="text-xs text-[rgb(var(--muted-foreground))] line-clamp-1 max-w-xs">{q.description}</div>
                                                    </td>
                                                    <td className="px-8 py-5">
                                                        <div className="font-medium text-sm">{q.authorName || 'Anonymous'}</div>
                                                        <div className="text-[10px] text-[rgb(var(--muted-foreground))]">{q.authorEmail}</div>
                                                    </td>
                                                    <td className="px-8 py-5">
                                                        <span className="px-3 py-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg text-xs font-bold">
                                                            {q.questions.length} questions
                                                        </span>
                                                    </td>
                                                    <td className="px-8 py-5 text-right space-x-2">
                                                        <Button
                                                            size="icon"
                                                            variant="ghost"
                                                            onClick={() => router.push(`/courses/${q.id}`)}
                                                            className="rounded-xl text-zinc-500 hover:bg-zinc-100"
                                                        >
                                                            <ExternalLink className="h-4 w-4" />
                                                        </Button>
                                                        <Button
                                                            size="icon"
                                                            variant="ghost"
                                                            onClick={() => handleDeleteQuiz(q.id!)}
                                                            className="rounded-xl text-red-500 hover:bg-red-50"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </td>
                                                </tr>
                                            ))
                                        )
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
                </div>
            </main>
        </div>
    );
}
