"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/layout/Navbar";
import { MaintenanceModeControl } from "@/components/admin/MaintenanceModeControl";
import { AIChatManager } from "@/components/admin/AIChatManager";
import { AnnouncementManager } from "@/components/admin/AnnouncementManager";
import { MonkoinPromoCodeManager } from "@/components/admin/MonkoinPromoCodeManager";
import { PaymentNotificationDemo } from "@/components/admin/PaymentNotificationDemo";
import { PaymentRequestManager } from "@/components/admin/PaymentRequestManager";
import {
    getAllUsers,
    getAllQuizzesAdmin,
    getSystemStats,
    updateUserRole,
    deleteUserAdmin,
    UserProfile
} from "@/services/adminService";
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
    MoreVertical,
    CheckCircle2,
    XCircle,
    UserCircle,
    Trophy,
    Crown,
    Medal,
    Star,
    Coins,
    Bot,
    CreditCard,
    FileCheck2,
} from "lucide-react";
import { toast } from "sonner";

export default function AdminDashboardPage() {
    const { user, isAdmin, loading: authLoading } = useAuth();
    const { t, language } = useLanguage();
    const router = useRouter();

    const [activeTab, setActiveTab] = useState<'stats' | 'users' | 'quizzes' | 'reviews' | 'monkoins' | 'payment-requests' | 'payment-demo' | 'announcements' | 'ai'>('stats');
    const [stats, setStats] = useState<any>(null);
    const [users, setUsers] = useState<UserProfile[]>([]);
    const [quizzes, setQuizzes] = useState<QuizData[]>([]);
    const [appRatings, setAppRatings] = useState<AppRating[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [rankingPeriod, setRankingPeriod] = useState<'day' | 'month' | 'year'>('month');
    const [statsChartMode, setStatsChartMode] = useState<'bar' | 'ring'>('bar');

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
            const [u, q, ratings] = await Promise.all([
                getAllUsers(),
                getAllQuizzesAdmin(),
                getAppRatingsForAdmin(),
            ]);
            const s = await getSystemStats(u, q);
            setStats(s);
            setUsers(u);
            setQuizzes(q);
            setAppRatings(ratings);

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

    return (
        <div className="min-h-screen bg-[rgb(var(--background))] pb-20">
            <Navbar />

            <main className="pt-32 px-6 max-w-7xl mx-auto animate-blur-reveal">
                {/* Header */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-6">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <div className="p-2 bg-red-500 text-white rounded-xl shadow-lg shadow-red-500/20">
                                <Shield className="h-6 w-6" />
                            </div>
                            <h1 className="text-4xl font-black tracking-tight">{t.admin.title}</h1>
                        </div>
                        <p className="text-[rgb(var(--muted-foreground))]">
                            {translateUI(language, 'Quản lý toàn bộ hệ thống và người dùng', 'Manage the entire system and users')}
                        </p>
                    </div>

                    <div className="flex flex-wrap bg-[rgb(var(--card))] p-1 rounded-2xl border border-[rgb(var(--border))] shadow-sm">
                        <button
                            onClick={() => setActiveTab('stats')}
                            className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'stats' ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/20' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
                        >
                            {t.admin.stats}
                        </button>
                        <button
                            onClick={() => setActiveTab('users')}
                            className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'users' ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/20' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
                        >
                            {t.admin.users}
                        </button>
                        <button
                            onClick={() => setActiveTab('quizzes')}
                            className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'quizzes' ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/20' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
                        >
                            {t.admin.quizzes}
                        </button>
                        <button
                            onClick={() => setActiveTab('reviews')}
                            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'reviews' ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/20' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
                        >
                            <Star className="h-4 w-4" />
                            {translateUI(language, 'Đánh giá', 'Reviews')}
                            {pendingRatings.length > 0 && (
                                <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] text-white">
                                    {pendingRatings.length}
                                </span>
                            )}
                        </button>
                        <button
                            onClick={() => setActiveTab('monkoins')}
                            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'monkoins' ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/20' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
                        >
                            <Coins className="h-4 w-4" />
                            Monkoins
                        </button>
                        <button
                            onClick={() => setActiveTab('payment-requests')}
                            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'payment-requests' ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/20' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
                        >
                            <FileCheck2 className="h-4 w-4" />
                            {translateUI(language, 'Yêu cầu thanh toán', 'Payment requests')}
                        </button>
                        <button
                            onClick={() => setActiveTab('payment-demo')}
                            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'payment-demo' ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/20' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
                        >
                            <CreditCard className="h-4 w-4" />
                            {translateUI(language, 'Demo thanh toán', 'Payment demo')}
                        </button>
                        <button
                            onClick={() => setActiveTab('ai')}
                            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'ai' ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/20' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
                        >
                            <Bot className="h-4 w-4" />
                            {translateUI(language, 'Quản lý AI', 'AI Management')}
                        </button>
                        <button
                            onClick={() => setActiveTab('announcements')}
                            className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'announcements' ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/20' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
                        >
                            {translateUI(language, 'Thông báo', 'Announcements')}
                        </button>
                        <button
                            onClick={() => router.push('/admin/chat')}
                            className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800`}
                        >
                            {translateUI(language, 'Quản lý Chat', 'Chat Management')}
                        </button>
                    </div>
                </div>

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
                {activeTab === 'payment-demo' && (
                    <PaymentNotificationDemo users={users} />
                )}
                {activeTab === 'payment-requests' && (
                    <PaymentRequestManager />
                )}

                {activeTab === 'stats' && stats && (
                    <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
                        <Card className="border-none bg-gradient-to-br from-sky-500 to-sky-600 text-white rounded-[32px] overflow-hidden relative group">
                            <Users className="absolute right-[-20px] top-[-20px] h-40 w-40 opacity-10 group-hover:rotate-12 transition-transform duration-500" />
                            <CardContent className="p-8">
                                <p className="text-sky-100 font-bold uppercase tracking-wider text-xs mb-2">{t.admin.totalUsers}</p>
                                <h3 className="text-5xl font-black">{stats.totalUsers}</h3>
                                <div className="mt-4 flex items-center gap-2 text-sm text-sky-100/80">
                                    <div className="h-1 w-20 bg-white/20 rounded-full overflow-hidden">
                                        <div className="h-full bg-white w-[60%]" />
                                    </div>
                                    Active accounts
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-none bg-gradient-to-br from-emerald-500 to-emerald-600 text-white rounded-[32px] overflow-hidden relative group">
                            <BookOpen className="absolute right-[-20px] top-[-20px] h-40 w-40 opacity-10 group-hover:rotate-12 transition-transform duration-500" />
                            <CardContent className="p-8">
                                <p className="text-emerald-100 font-bold uppercase tracking-wider text-xs mb-2">{t.admin.totalQuizzes}</p>
                                <h3 className="text-5xl font-black">{stats.totalQuizzes}</h3>
                                <div className="mt-4 flex items-center gap-2 text-sm text-emerald-100/80">
                                    <div className="h-1 w-20 bg-white/20 rounded-full overflow-hidden">
                                        <div className="h-full bg-white w-[85%]" />
                                    </div>
                                    Shared knowledge
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-none bg-gradient-to-br from-amber-500 to-amber-600 text-white rounded-[32px] overflow-hidden relative group">
                            <BarChart3 className="absolute right-[-20px] top-[-20px] h-40 w-40 opacity-10 group-hover:rotate-12 transition-transform duration-500" />
                            <CardContent className="p-8">
                                <p className="text-amber-100 font-bold uppercase tracking-wider text-xs mb-2">{t.admin.totalAttempts}</p>
                                <h3 className="text-5xl font-black">{stats.totalResults}</h3>
                                <div className="mt-4 flex items-center gap-2 text-sm text-amber-100/80">
                                    <div className="h-1 w-20 bg-white/20 rounded-full overflow-hidden">
                                        <div className="h-full bg-white w-[40%]" />
                                    </div>
                                    Learning progress
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    <section className="grid gap-6 mb-10 lg:grid-cols-[1.35fr_0.65fr]">
                        <Card className="retro-panel">
                            <CardContent className="p-6">
                                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <p className="text-xs font-black uppercase tracking-[0.16em] text-sky-600">SYSTEM ACTIVITY</p>
                                        <h2 className="mt-1 text-xl font-black">{translateUI(language, 'Lượt làm bài 7 ngày gần nhất', 'Quiz attempts in the last 7 days')}</h2>
                                    </div>
                                    <div className="flex gap-2">
                                        <Button size="sm" variant={statsChartMode === 'bar' ? 'primary' : 'outline'} onClick={() => setStatsChartMode('bar')}>
                                            {translateUI(language, 'Cột', 'Bars')}
                                        </Button>
                                        <Button size="sm" variant={statsChartMode === 'ring' ? 'primary' : 'outline'} onClick={() => setStatsChartMode('ring')}>
                                            {translateUI(language, 'Chi tiết', 'Details')}
                                        </Button>
                                    </div>
                                </div>

                                {statsChartMode === 'bar' ? (
                                    <div className="flex h-56 items-end gap-3 border-b-4 border-l-4 border-[rgb(var(--border))] px-3 pb-2">
                                        {stats.activity.map((item: { label: string; attempts: number }) => {
                                            const max = Math.max(1, ...stats.activity.map((entry: { attempts: number }) => entry.attempts));
                                            const height = Math.max(8, Math.round((item.attempts / max) * 180));
                                            return (
                                                <div key={item.label} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                                                    <span className="text-xs font-black text-sky-700 dark:text-sky-300">{item.attempts}</span>
                                                    <div className="w-full max-w-12 rounded-t-md border-2 border-sky-900/20 bg-gradient-to-t from-sky-600 to-cyan-300 shadow-[inset_0_-5px_0_rgba(30,64,175,0.18)]" style={{ height }} />
                                                    <span className="text-[11px] font-bold uppercase text-[rgb(var(--muted-foreground))]">{item.label}</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        {stats.activity.map((item: { label: string; attempts: number }) => (
                                            <div key={item.label} className="flex items-center justify-between rounded-2xl border-2 border-[rgb(var(--border))]/60 bg-[rgb(var(--muted))]/35 p-4">
                                                <span className="font-black uppercase">{item.label}</span>
                                                <span className="rounded-xl bg-sky-600 px-3 py-2 text-lg font-black text-white">{item.attempts}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        <Card className="retro-panel">
                            <CardContent className="p-6">
                                <div className="mb-5">
                                    <p className="text-xs font-black uppercase tracking-[0.16em] text-amber-600">HARD WORKERS</p>
                                    <h2 className="mt-1 text-xl font-black">{translateUI(language, 'Người chăm chỉ nhất', 'Most active learners')}</h2>
                                </div>
                                <div className="mb-4 grid grid-cols-3 gap-2">
                                    {(['day', 'month', 'year'] as const).map(period => (
                                        <Button key={period} size="sm" variant={rankingPeriod === period ? 'primary' : 'outline'} onClick={() => setRankingPeriod(period)}>
                                            {period === 'day' ? 'Ngày' : period === 'month' ? 'Tháng' : 'Năm'}
                                        </Button>
                                    ))}
                                </div>
                                {(rankingPeriod === 'day' ? stats.topDay : rankingPeriod === 'month' ? stats.topMonth : stats.topYear).map((person: { name: string; attempts: number }, index: number) => (
                                    <div key={`${person.name}-${index}`} className="mb-2 flex items-center gap-3 rounded-2xl border-2 border-[rgb(var(--border))]/50 p-3">
                                        <span className={`flex h-9 w-9 items-center justify-center rounded-full border-2 ${index === 0 ? 'border-amber-400 bg-amber-100 text-amber-700' : index === 1 ? 'border-zinc-400 bg-zinc-100 text-zinc-600' : 'border-orange-400 bg-orange-100 text-orange-700'}`}>
                                            {index === 0 ? <Crown className="h-5 w-5" /> : index === 1 ? <Medal className="h-5 w-5" /> : index + 1}
                                        </span>
                                        <span className="min-w-0 flex-1 truncate font-black">{person.name}</span>
                                        <span className="text-sm font-black text-sky-600">{person.attempts} bài</span>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    </section>

                    <section className="grid gap-6 mb-10 lg:grid-cols-2">
                        <Card className="retro-panel">
                            <CardContent className="p-6">
                                <div className="mb-5">
                                    <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-600">TOP QUIZZES</p>
                                    <h2 className="mt-1 text-xl font-black">{translateUI(language, 'Các bài làm nhiều nhất', 'Most attempted quizzes')}</h2>
                                </div>
                                <div className="space-y-4">
                                    {stats.topQuizzes.map((quiz: { name: string; attempts: number }, index: number) => {
                                        const max = Math.max(1, ...stats.topQuizzes.map((item: { attempts: number }) => item.attempts));
                                        const percent = Math.round((quiz.attempts / max) * 100);
                                        return (
                                            <div key={`${quiz.name}-${index}`}>
                                                <div className="mb-1 flex items-center justify-between gap-3">
                                                    <span className="truncate font-bold">{index + 1}. {quiz.name}</span>
                                                    <span className="font-black text-emerald-600">{quiz.attempts}</span>
                                                </div>
                                                <div className="h-4 border-2 border-[rgb(var(--border))]/40 bg-[rgb(var(--muted))]/40">
                                                    <div className="h-full bg-gradient-to-r from-emerald-600 to-lime-400" style={{ width: `${percent}%` }} />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </CardContent>
                        </Card>
                        <Card className="retro-panel">
                            <CardContent className="p-6">
                                <div className="mb-5">
                                    <p className="text-xs font-black uppercase tracking-[0.16em] text-violet-600">CONTENT MIX</p>
                                    <h2 className="mt-1 text-xl font-black">{translateUI(language, 'Cơ cấu quiz và lượt làm', 'Quiz and attempt mix')}</h2>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    {[
                                        { label: translateUI(language, 'Người dùng', 'Users'), value: stats.totalUsers, color: 'bg-sky-500' },
                                        { label: translateUI(language, 'Quiz', 'Quizzes'), value: stats.totalQuizzes, color: 'bg-emerald-500' },
                                        { label: translateUI(language, 'Lượt làm', 'Attempts'), value: stats.totalResults, color: 'bg-amber-500' },
                                        { label: translateUI(language, 'TB/lượt', 'Avg/user'), value: stats.totalUsers ? Math.round(stats.totalResults / stats.totalUsers) : 0, color: 'bg-violet-500' },
                                    ].map(item => (
                                        <div key={item.label} className="rounded-2xl border-2 border-[rgb(var(--border))]/50 p-4">
                                            <div className={`mb-3 h-3 w-12 ${item.color}`} />
                                            <p className="text-3xl font-black">{item.value}</p>
                                            <p className="mt-1 text-xs font-bold uppercase text-[rgb(var(--muted-foreground))]">{item.label}</p>
                                        </div>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>
                    </section>
                    </>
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
            </main>
        </div>
    );
}
