"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { BadgeCheck, Crown, Coins, Copy, QrCode, ShieldCheck, Sparkles } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { MonkoinCodeRedeemer } from "@/components/coins/MonkoinCodeRedeemer";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/contexts/AuthContext";
import { MONKOIN_TOP_UP_PACKAGES, type MonkoinTopUpPackageId } from "@/lib/monkoinShop";
import {
    createMonkoinPaymentRequest,
    getMonkoinBalance,
    purchaseMembershipWithMonkoins,
} from "@/services/monkoinService";
import { toast } from "sonner";
import {
    DEFAULT_MONKOINS_PER_1000_VND,
    getMembershipMonkoinCost,
    type MembershipPackage,
    type MembershipPeriod,
} from "@/lib/membershipPackages";

const bankId = process.env.NEXT_PUBLIC_VIETQR_BANK_ID || "";
const accountNumber = process.env.NEXT_PUBLIC_VIETQR_ACCOUNT_NO || "";
const accountName = process.env.NEXT_PUBLIC_VIETQR_ACCOUNT_NAME || "";
const hasBankConfig = Boolean(bankId && accountNumber && accountName);

function createTransferReference(userId: string) {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(5));
    const suffix = Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("").toUpperCase();
    return `MQ${userId.slice(0, 6).toUpperCase()}${suffix}`;
}

function toExpiryDate(expiry: string | Date | { toDate: () => Date } | null | undefined): Date | null {
    if (!expiry) return null;
    const date = typeof expiry === "object" && "toDate" in expiry
        ? expiry.toDate()
        : new Date(expiry);
    return Number.isFinite(date.getTime()) ? date : null;
}

function getRemainingMembershipLabel(expiry: string | Date | { toDate: () => Date } | null | undefined) {
    const expiryDate = toExpiryDate(expiry);
    if (!expiryDate || expiryDate.getTime() <= Date.now()) return null;
    const remainingDays = Math.max(1, Math.ceil((expiryDate.getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
    return `${remainingDays} ngày`;
}

export default function ShopPage() {
    const { user, userData, loading, login, refreshUserData } = useAuth();
    const [selectedPackageId, setSelectedPackageId] = useState<MonkoinTopUpPackageId | null>(null);
    const [packagePeriod, setPackagePeriod] = useState<"day" | "month" | "year">("day");
    const [transferReference, setTransferReference] = useState("");
    const [copied, setCopied] = useState(false);
    const [requestState, setRequestState] = useState<"idle" | "sending" | "submitted">("idle");
    const [paymentRequestId, setPaymentRequestId] = useState("");
    const [membershipPackages, setMembershipPackages] = useState<(MembershipPackage & { active: boolean })[]>([]);
    const [membershipPeriod, setMembershipPeriod] = useState<MembershipPeriod>("day");
    const [selectedMembership, setSelectedMembership] = useState<(MembershipPackage & { active: boolean }) | null>(null);
    const [membershipRequestState, setMembershipRequestState] = useState<"idle" | "sending" | "submitted">("idle");
    const [membershipQrExpiresAt, setMembershipQrExpiresAt] = useState<number | null>(null);
    const [membershipQrRemaining, setMembershipQrRemaining] = useState(0);
    const [monkoinsPer1000Vnd, setMonkoinsPer1000Vnd] = useState(DEFAULT_MONKOINS_PER_1000_VND);
    const [monkoinBalance, setMonkoinBalance] = useState(0);
    const [membershipPurchaseState, setMembershipPurchaseState] = useState<"idle" | "purchasing">("idle");

    const selectedPackage = MONKOIN_TOP_UP_PACKAGES.find(item => item.id === selectedPackageId);
    useEffect(() => {
        fetch("/api/membership-packages", { cache: "no-store" })
            .then(response => response.json())
            .then(result => {
                if (Array.isArray(result.packages)) setMembershipPackages(result.packages.map((item: MembershipPackage & { active?: boolean }) => ({ ...item, active: item.active !== false })));
                if (typeof result.monkoinsPer1000Vnd === "number") setMonkoinsPer1000Vnd(result.monkoinsPer1000Vnd);
            })
            .catch(error => console.error("Could not load membership packages:", error));
    }, []);

    useEffect(() => {
        if (!user) {
            setMonkoinBalance(0);
            return;
        }
        void getMonkoinBalance()
            .then(setMonkoinBalance)
            .catch(error => console.error("Could not load Monkoins balance:", error));
    }, [user]);

    useEffect(() => {
        if (!membershipQrExpiresAt) return;
        const updateRemaining = () => {
            const remaining = Math.max(0, membershipQrExpiresAt - Date.now());
            setMembershipQrRemaining(remaining);
            if (remaining === 0) {
                setSelectedMembership(null);
                setMembershipQrExpiresAt(null);
                setMembershipRequestState("idle");
                toast.info("Mã QR đã hết hạn sau 30 phút.");
            }
        };
        updateRemaining();
        const interval = window.setInterval(updateRemaining, 1000);
        return () => window.clearInterval(interval);
    }, [membershipQrExpiresAt]);
    const qrUrl = selectedPackage && hasBankConfig
        ? `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(accountNumber)}-compact2.png?${new URLSearchParams({
            amount: String(selectedPackage.price),
            addInfo: transferReference,
            accountName,
        }).toString()}`
        : "";
    const membershipQrUrl = selectedMembership && hasBankConfig
        ? `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(accountNumber)}-compact2.png?${new URLSearchParams({
            amount: String(selectedMembership.price),
            addInfo: transferReference,
            accountName,
        }).toString()}`
        : "";

    const selectPackage = (packageId: MonkoinTopUpPackageId) => {
        if (!user) return;
        setSelectedPackageId(packageId);
        setSelectedMembership(null);
        setMembershipQrExpiresAt(null);
        setTransferReference(createTransferReference(user.uid));
        setCopied(false);
        setRequestState("idle");
        setPaymentRequestId("");
    };

    const copyReference = async () => {
        try {
            await navigator.clipboard.writeText(transferReference);
            setCopied(true);
        } catch (error) {
            console.error("Could not copy the bank transfer reference:", error);
        }
    };

    const submitPaymentRequest = async () => {
        if (!user || !selectedPackage || !transferReference || requestState === "sending") return;
        setRequestState("sending");
        try {
            const result = await createMonkoinPaymentRequest(selectedPackage.id, transferReference);
            setPaymentRequestId(result.requestId);
            setRequestState("submitted");
            toast.success("Đã gửi yêu cầu thanh toán để admin đối soát.");
        } catch (error) {
            console.error("Could not submit Monkoins payment request:", error);
            setRequestState("idle");
            toast.error(error instanceof Error && error.message === "PAYMENT_REQUEST_ALREADY_EXISTS"
                ? "Mã chuyển khoản này đã được gửi trước đó."
                : "Không thể gửi yêu cầu thanh toán. Vui lòng thử lại.");
        }
    };

    const selectMembership = (item: MembershipPackage & { active: boolean }) => {
        if (!user) return;
        setSelectedMembership(item);
        setTransferReference(createTransferReference(user.uid));
        setMembershipRequestState("idle");
        const expiresAt = Date.now() + 30 * 60 * 1000;
        setMembershipQrExpiresAt(expiresAt);
        setMembershipQrRemaining(expiresAt - Date.now());
        setSelectedPackageId(null);
    };

    const submitMembershipRequest = async () => {
        if (!user || !selectedMembership || !transferReference || membershipRequestState === "sending") return;
        setMembershipRequestState("sending");
        try {
            await createMonkoinPaymentRequest(selectedMembership.id, transferReference);
            setMembershipRequestState("submitted");
            toast.success("Đã gửi yêu cầu kích hoạt gói VIP/SVIP.");
        } catch (error) {
            console.error("Could not submit membership payment request:", error);
            setMembershipRequestState("idle");
            toast.error("Không thể gửi yêu cầu thanh toán. Vui lòng thử lại.");
        }
    };

    const purchaseMembership = async () => {
        if (!selectedMembership || membershipPurchaseState === "purchasing") return;
        const coinsCost = getMembershipMonkoinCost(selectedMembership.price, monkoinsPer1000Vnd);
        if (monkoinBalance < coinsCost) {
            toast.error(`Bạn cần ${coinsCost.toLocaleString("vi-VN")} Monkoins cho gói này.`);
            return;
        }
        setMembershipPurchaseState("purchasing");
        try {
            const result = await purchaseMembershipWithMonkoins(selectedMembership.id, crypto.randomUUID());
            setMonkoinBalance(result.balance);
            await refreshUserData();
            toast.success(`${selectedMembership.label} đã được kích hoạt bằng Monkoins.`);
        } catch (error) {
            console.error("Could not purchase membership with Monkoins:", error);
            const errorCode = error instanceof Error ? error.message : "";
            toast.error(errorCode === "NOT_ENOUGH_MONKOINS"
                ? "Số dư Monkoins không đủ cho gói này."
                : "Không thể đổi Monkoins sang gói VIP/SVIP. Vui lòng thử lại.");
        } finally {
            setMembershipPurchaseState("idle");
        }
    };

    return (
        <main className="relative min-h-screen bg-[rgb(var(--background))] text-[rgb(var(--foreground))]">
            <Navbar />
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[460px] bg-gradient-to-b from-sky-200/60 via-blue-100/25 to-transparent dark:from-sky-950/45 dark:via-indigo-950/20" />
            <div className="relative mx-auto max-w-5xl px-4 pb-12 pt-28 sm:px-6 sm:pt-32">
                <header className="relative mb-10 overflow-hidden rounded-[2rem] bg-gradient-to-br from-sky-600 via-blue-600 to-indigo-700 px-6 py-9 text-white shadow-[0_18px_50px_rgba(37,99,235,0.22)] sm:px-10 sm:py-12">
                    <div aria-hidden className="absolute -right-10 -top-20 h-64 w-64 rounded-full border-[28px] border-white/10" />
                    <div aria-hidden className="absolute -bottom-28 right-36 h-56 w-56 rounded-full bg-cyan-300/15 blur-2xl" />
                    <div className="relative max-w-2xl">
                        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold tracking-wide text-sky-50">
                            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                            VIP / SVIP • THANH TOÁN BẰNG QR
                        </div>
                        <h1 className="text-3xl font-black leading-tight tracking-tight sm:text-5xl">
                            Chọn gói thành viên,<br className="hidden sm:block" /> mở khóa trải nghiệm
                        </h1>
                        <p className="mt-4 max-w-xl text-sm leading-relaxed text-blue-50 sm:text-base">
                            Chọn VIP hoặc SVIP theo ngày, tháng hoặc năm, rồi quét mã bằng ứng dụng ngân hàng.
                        </p>
                    </div>
                    <div aria-hidden className="absolute bottom-7 right-9 hidden rotate-12 text-7xl text-amber-300/90 drop-shadow-lg sm:block">
                        <Coins className="h-24 w-24" />
                    </div>
                </header>

                {userData && (userData.role === "admin" || userData.role === "vip" || userData.role === "svip") && (
                    <section className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-amber-200/70 bg-amber-50/80 px-5 py-4 dark:border-amber-900/50 dark:bg-amber-950/25">
                        <div className="flex items-center gap-3">
                            <Crown className="h-5 w-5 text-amber-600 dark:text-amber-300" />
                            <div>
                                <p className="text-sm font-black uppercase">{userData.role === "admin" ? "Admin · VIP + SVIP" : userData.role}</p>
                                <p className="text-xs text-[rgb(var(--muted-foreground))]">
                                    Thời hạn: <strong>{userData.role === "admin" ? "Vĩnh viễn" : getRemainingMembershipLabel(userData.membershipExpiresAt) || "Đã hết hạn"}</strong>
                                </p>
                            </div>
                        </div>
                        {userData.role !== "admin" && toExpiryDate(userData.membershipExpiresAt) && (
                            <span className="hidden text-xs text-[rgb(var(--muted-foreground))] sm:block">
                                Đến {toExpiryDate(userData.membershipExpiresAt)!.toLocaleDateString("vi-VN")}
                            </span>
                        )}
                    </section>
                )}

                <section aria-labelledby="membership-title" className="mb-10">
                    <div className="mb-5">
                        <h2 id="membership-title" className="text-xl font-black sm:text-2xl">Gói VIP / SVIP</h2>
                        <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">
                            Chọn gói để thanh toán bằng QR hoặc đổi Monkoins{user ? ` · Số dư ${monkoinBalance.toLocaleString("vi-VN")} Monkoins` : ""}.
                        </p>
                    </div>
                    <div className="mb-4 flex flex-wrap gap-2">
                        {(["day", "month", "year"] as const).map(period => (
                            <button key={period} type="button" onClick={() => setMembershipPeriod(period)}
                                className={`rounded-xl px-4 py-2 text-sm font-bold transition ${membershipPeriod === period ? "bg-sky-600 text-white" : "border border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))] text-[rgb(var(--muted-foreground))]"}`}>
                                {period === "day" ? "Theo ngày" : period === "month" ? "Theo tháng" : "Theo năm"}
                            </button>
                        ))}
                    </div>
                    <div className="grid items-stretch gap-4 md:grid-cols-2">
                        {(["vip", "svip"] as const).map(tier => (
                            <div key={tier} className="rounded-3xl border border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))] p-4">
                                <div className="mb-3 flex items-center justify-between">
                                    <span className={`rounded-full px-3 py-1 text-xs font-black ${tier === "vip" ? "bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300" : "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"}`}>{tier.toUpperCase()}</span>
                                    <span className="text-xs text-[rgb(var(--muted-foreground))]">{membershipPeriod === "day" ? "Gói theo ngày" : membershipPeriod === "month" ? "Gói theo tháng" : "Gói theo năm"}</span>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-1 lg:grid-cols-3">
                                    {membershipPackages.filter(item => item.tier === tier && item.period === membershipPeriod).map(item => {
                                        const selected = selectedMembership?.id === item.id;
                                        const coinsCost = getMembershipMonkoinCost(item.price, monkoinsPer1000Vnd);
                                        return (
                                            <button key={item.id} type="button" onClick={() => selectMembership(item)} disabled={!user || loading}
                                                className={`min-h-44 rounded-2xl border p-5 text-left transition hover:-translate-y-1 hover:shadow-lg ${selected ? "border-amber-500 bg-amber-50 ring-2 ring-amber-400/20 dark:bg-amber-950/30" : "border-[rgba(var(--border),0.18)] bg-[rgb(var(--background))]/60"}`}>
                                                <span className="block text-sm font-black">{item.label.replace(`${tier.toUpperCase()} `, "")}</span>
                                                <span className="mt-3 block text-xl font-black text-sky-700 dark:text-sky-300">{item.price.toLocaleString("vi-VN")}đ</span>
                                                <span className="mt-2 block text-sm font-bold text-amber-700 dark:text-amber-300">{coinsCost.toLocaleString("vi-VN")} Monkoins</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                    {selectedMembership && user && (
                        <div className="mt-5 rounded-3xl border border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))] p-5 sm:p-7">
                            {membershipRequestState === "submitted" ? (
                                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 font-bold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                                    Đã gửi yêu cầu kích hoạt {selectedMembership.label}. Admin sẽ đối soát và kích hoạt sau khi xác nhận thanh toán.
                                </div>
                            ) : (
                                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                                    <div>
                                        <p className="font-black">{selectedMembership.label} • {selectedMembership.price.toLocaleString("vi-VN")}đ</p>
                                        <p className="mt-1 text-xs text-[rgb(var(--muted-foreground))]">Nội dung chuyển khoản: <strong className="font-mono">{transferReference}</strong></p>
                                        {membershipQrRemaining > 0 && (
                                            <p className="mt-2 text-xs font-bold text-amber-700 dark:text-amber-300">
                                                QR hết hạn sau {Math.floor(membershipQrRemaining / 60000)}:{String(Math.floor((membershipQrRemaining % 60000) / 1000)).padStart(2, "0")}
                                            </p>
                                        )}
                                    </div>
                                    {membershipQrUrl && (
                                        <Image src={membershipQrUrl} alt={`QR thanh toán ${selectedMembership.label}`} width={240} height={240} unoptimized className="h-60 w-60 rounded-2xl border border-slate-100 bg-white p-3" />
                                    )}
                                    <Button type="button" onClick={() => void submitMembershipRequest()} disabled={membershipRequestState === "sending"} className="gap-2 rounded-xl">
                                        <ShieldCheck className="h-4 w-4" />
                                        {membershipRequestState === "sending" ? "Đang gửi..." : "Tôi đã chuyển khoản"}
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => void purchaseMembership()}
                                        disabled={membershipPurchaseState === "purchasing" || monkoinBalance < getMembershipMonkoinCost(selectedMembership.price, monkoinsPer1000Vnd)}
                                        className="gap-2 rounded-xl"
                                    >
                                        <Coins className="h-4 w-4" />
                                        {membershipPurchaseState === "purchasing" ? "Đang đổi..." : `Đổi ${getMembershipMonkoinCost(selectedMembership.price, monkoinsPer1000Vnd).toLocaleString("vi-VN")} Monkoins`}
                                    </Button>
                                </div>
                            )}
                        </div>
                    )}
                </section>

                <section aria-labelledby="top-up-title" className="mb-10">
                    <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
                        <div>
                            <h2 id="top-up-title" className="text-xl font-black sm:text-2xl">Chọn gói nạp</h2>
                            <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">Thanh toán một lần, không tự động gia hạn.</p>
                        </div>
                        <span className="rounded-full border border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))]/70 px-3 py-1.5 text-xs font-semibold text-[rgb(var(--muted-foreground))]">
                            An toàn • Minh bạch
                        </span>
                    </div>
                    <div className="mb-4 inline-flex rounded-2xl border border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))]/80 p-1">
                        {([
                            ["day", "Theo ngày"],
                            ["month", "Theo tháng"],
                            ["year", "Theo năm"],
                        ] as const).map(([period, label]) => (
                            <button
                                key={period}
                                type="button"
                                onClick={() => setPackagePeriod(period)}
                                className={`rounded-xl px-4 py-2 text-sm font-bold transition ${packagePeriod === period
                                    ? "bg-sky-600 text-white shadow-md"
                                    : "text-[rgb(var(--muted-foreground))] hover:bg-sky-50 hover:text-sky-700 dark:hover:bg-sky-950/40"
                                    }`}
                                aria-pressed={packagePeriod === period}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    <div className="grid items-stretch gap-4 md:grid-cols-3">
                        {MONKOIN_TOP_UP_PACKAGES.filter(item => item.duration === packagePeriod).map(item => {
                            const selected = selectedPackageId === item.id;
                            const popular = item.id === "month-6";
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => selectPackage(item.id)}
                                    disabled={!user || loading}
                                    aria-pressed={selected}
                                    className={`group relative flex min-h-64 flex-col rounded-[2rem] border p-7 text-left transition duration-200 hover:-translate-y-1 hover:shadow-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-400/30 disabled:cursor-not-allowed disabled:opacity-60 ${selected
                                        ? "border-sky-500 bg-gradient-to-br from-sky-50 to-white shadow-[0_14px_36px_rgba(14,165,233,0.16)] ring-2 ring-sky-400/20 dark:from-sky-950/50 dark:to-[rgb(var(--card))]"
                                        : "border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))]/80 shadow-[0_8px_24px_rgba(var(--shadow-rgb),0.06)] hover:border-sky-400/60"
                                        } ${popular ? "md:scale-[1.025] md:shadow-[0_14px_36px_rgba(14,165,233,0.12)]" : ""}`}
                                >
                                    {popular && (
                                        <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-amber-950 shadow-md">
                                            Được chọn nhiều
                                        </span>
                                    )}
                                    <span className="flex items-center justify-between gap-2">
                                        <span className={`text-xs font-bold uppercase tracking-wide ${selected ? "text-sky-700 dark:text-sky-300" : "text-[rgb(var(--muted-foreground))]"}`}>{item.label}</span>
                                        {selected && <BadgeCheck className="h-5 w-5 text-sky-600 dark:text-sky-300" />}
                                    </span>
                                    <span className="mt-4 block text-3xl font-black tracking-tight">{item.price.toLocaleString("vi-VN")}<span className="ml-1 text-base font-bold">đ</span></span>
                                    <span className="mt-4 flex items-center gap-2.5 rounded-2xl bg-amber-100/75 px-3 py-2.5 font-bold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-400/20">
                                            <Coins className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                                        </span>
                                        <span>{item.coins.toLocaleString("vi-VN")} <span className="text-xs font-semibold">Monkoins</span></span>
                                    </span>
                                    <span className="mt-auto pt-3 text-xs font-semibold text-[rgb(var(--muted-foreground))]">
                                        {selected ? "Đã chọn — tiếp tục bên dưới" : "Nhấn để chọn gói này"}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </section>

                {!user && !loading && (
                    <section className="mb-8 flex flex-col items-center justify-between gap-4 rounded-3xl border border-sky-200/80 bg-sky-50/90 p-5 text-center shadow-sm dark:border-sky-900 dark:bg-sky-950/30 sm:flex-row sm:text-left">
                        <div>
                            <p className="font-bold">Đăng nhập để chọn gói VIP/SVIP</p>
                            <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">Mã QR sẽ đi kèm nội dung chuyển khoản riêng cho tài khoản của bạn.</p>
                        </div>
                        <Button onClick={() => void login()} className="w-full rounded-xl sm:w-auto">Đăng nhập Google</Button>
                    </section>
                )}

                {selectedPackage && user && (
                    <section className="mb-8 grid scroll-mt-24 gap-6 rounded-3xl border border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))]/90 p-5 shadow-[0_16px_44px_rgba(var(--shadow-rgb),0.08)] sm:grid-cols-[1fr_auto] sm:gap-10 sm:p-7">
                        <div>
                            <span className="inline-flex items-center gap-2 rounded-full bg-sky-100 px-3 py-1.5 text-xs font-bold text-sky-800 dark:bg-sky-900/50 dark:text-sky-200">
                                <QrCode className="h-4 w-4" /> BƯỚC 2 • THANH TOÁN
                            </span>
                            <h2 className="mt-3 flex items-center gap-2 text-xl font-black sm:text-2xl">
                                Quét mã để chuyển khoản
                            </h2>
                            <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">
                                Gói {selectedPackage.coins.toLocaleString("vi-VN")} Monkoins • {selectedPackage.price.toLocaleString("vi-VN")}đ
                            </p>
                            {hasBankConfig ? (
                                <>
                                    <dl className="mt-5 space-y-3 rounded-2xl bg-[rgb(var(--background))]/75 p-4 text-sm">
                                        <div className="flex flex-col justify-between gap-1 sm:flex-row sm:gap-4">
                                            <dt className="text-[rgb(var(--muted-foreground))]">Ngân hàng / số tài khoản</dt>
                                            <dd className="break-all font-bold sm:text-right">{bankId} / {accountNumber}</dd>
                                        </div>
                                        <div className="flex flex-col justify-between gap-1 sm:flex-row sm:gap-4">
                                            <dt className="text-[rgb(var(--muted-foreground))]">Chủ tài khoản</dt>
                                            <dd className="font-bold sm:text-right">{accountName}</dd>
                                        </div>
                                        <div className="flex flex-col justify-between gap-1 sm:flex-row sm:gap-4">
                                            <dt className="text-[rgb(var(--muted-foreground))]">Số tiền</dt>
                                            <dd className="font-black text-sky-700 sm:text-right dark:text-sky-300">{selectedPackage.price.toLocaleString("vi-VN")}đ</dd>
                                        </div>
                                        <div className="flex flex-col justify-between gap-1 sm:flex-row sm:gap-4">
                                            <dt className="text-[rgb(var(--muted-foreground))]">Nội dung chuyển khoản</dt>
                                            <dd className="flex items-center gap-2 font-mono font-bold sm:justify-end">
                                                {transferReference}
                                                <button type="button" onClick={() => void copyReference()} aria-label="Sao chép nội dung chuyển khoản" className="rounded-lg p-2 text-sky-700 transition hover:bg-sky-100 dark:text-sky-300 dark:hover:bg-sky-900/40">
                                                    <Copy className="h-4 w-4" aria-hidden="true" />
                                                </button>
                                            </dd>
                                        </div>
                                    </dl>
                                    <p aria-live="polite" className="mt-3 text-sm text-[rgb(var(--muted-foreground))]">
                                        {copied ? "Đã sao chép nội dung chuyển khoản." : "Vui lòng ghi đúng nội dung để hỗ trợ đối soát giao dịch."}
                                    </p>
                                </>
                            ) : (
                                <p role="alert" className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                                    Cửa hàng chưa được cấu hình tài khoản nhận tiền. Quản trị viên cần thiết lập
                                    {" "}NEXT_PUBLIC_VIETQR_BANK_ID, NEXT_PUBLIC_VIETQR_ACCOUNT_NO và NEXT_PUBLIC_VIETQR_ACCOUNT_NAME.
                                </p>
                            )}
                            <p className="mt-5 flex items-start gap-2 rounded-2xl border border-amber-200/70 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                                QR chỉ tạo thông tin chuyển khoản. Giao dịch hiện chưa được xác nhận tự động và Monkoins chưa tự cộng; hãy liên hệ quản trị viên kèm biên lai sau khi thanh toán.
                            </p>
                        </div>
                        {qrUrl && (
                            <div className="mx-auto flex w-fit flex-col items-center gap-3 self-center rounded-3xl border border-slate-100 bg-white p-4 shadow-[0_12px_36px_rgba(15,23,42,0.12)]">
                                <Image
                                    src={qrUrl}
                                    alt={`QR chuyển ${selectedPackage.price.toLocaleString("vi-VN")} đồng`}
                                    width={240}
                                    height={240}
                                    className="h-56 w-56 sm:h-60 sm:w-60"
                                    unoptimized
                                />
                                <span className="text-xs font-semibold text-slate-500">Mở app ngân hàng để quét</span>
                            </div>
                        )}
                        {hasBankConfig && (
                            <div className="border-t border-[rgba(var(--border),0.15)] pt-5 sm:col-span-2">
                                {requestState === "submitted" ? (
                                    <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/25 dark:text-emerald-200">
                                        <p className="font-bold">Đã gửi yêu cầu #{paymentRequestId}.</p>
                                        <p className="mt-1">Yêu cầu đang chờ admin đối soát giao dịch. Nếu được duyệt, voucher sẽ gửi vào chuông thông báo của bạn.</p>
                                    </div>
                                ) : (
                                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                                        <div>
                                            <p className="font-bold">Đã chuyển khoản xong?</p>
                                            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[rgb(var(--muted-foreground))]">
                                                Gửi yêu cầu để admin kiểm tra số tiền và nội dung chuyển khoản. Việc gửi yêu cầu chưa xác nhận tiền đã vào tài khoản.
                                            </p>
                                        </div>
                                        <Button
                                            type="button"
                                            onClick={() => void submitPaymentRequest()}
                                            disabled={requestState === "sending"}
                                            className="shrink-0 gap-2 rounded-xl"
                                        >
                                            <ShieldCheck className="h-4 w-4" />
                                            {requestState === "sending" ? "Đang gửi..." : "Tôi đã chuyển khoản"}
                                        </Button>
                                    </div>
                                )}
                            </div>
                        )}
                    </section>
                )}

                <section className="mb-8">
                    <h2 className="mb-3 flex items-center gap-2 text-xl font-black sm:text-2xl">
                        <Sparkles className="h-5 w-5 text-amber-500" /> Mã khuyến mãi
                    </h2>
                    <MonkoinCodeRedeemer />
                </section>

                <p className="text-center text-xs leading-relaxed text-[rgb(var(--muted-foreground))]">
                    QR được tạo miễn phí qua VietQR. Có thể phát sinh phí chuyển khoản tùy ngân hàng của bạn.
                </p>
            </div>
        </main>
    );
}
