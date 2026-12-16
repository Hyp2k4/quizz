import React, { useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Coins, Crown, Gift, Sparkles } from "lucide-react-native";
import { useApp } from "../../contexts/AppContext";
import { API_BASE_URL } from "../../lib/firebase";
import { ArcadeBadge, ArcadeButton, ArcadeCard, ArcadeHeader, ArcadeInput } from "../../components/ArcadeUI";

const MEMBERSHIP_TIERS = [
    {
        id: "vip-30",
        tier: "VIP",
        days: 30,
        price: "29.000đ",
        perksVi: ["Không giới hạn lượt làm Quiz", "Tăng giới hạn AI Tutor", "Huy hiệu VIP nổi bật"],
        perksEn: ["Unlimited quiz attempts", "Higher AI Tutor quota", "VIP profile badge"],
        color: "#0ea5e9",
    },
    {
        id: "svip-30",
        tier: "SVIP",
        days: 30,
        price: "59.000đ",
        perksVi: ["Toàn bộ quyền lợi VIP", "AI Tutor ưu tiên tốc độ cao", "Mở khóa mọi trang phục Mascot"],
        perksEn: ["All VIP benefits", "Priority AI Tutor", "Unlock all Mascot costumes"],
        color: "#8b5cf6",
    },
];

const MONKOIN_PACKS = [
    { id: "mk-500", coins: 500, price: "10.000đ", tag: "Starter" },
    { id: "mk-1500", coins: 1500, price: "25.000đ", tag: "Popular" },
    { id: "mk-4000", coins: 4000, price: "50.000đ", tag: "Best Value" },
];

export default function ShopScreen() {
    const { tokens, tr, user, profile, refreshProfile, language } = useApp();
    const [promoCode, setPromoCode] = useState("");
    const [redeeming, setRedeeming] = useState(false);

    const handleRedeem = async () => {
        if (!user) {
            Alert.alert(tr("Cần đăng nhập", "Sign in required"), tr("Vui lòng đăng nhập để nhập mã.", "Please sign in to redeem codes."));
            return;
        }
        if (!promoCode.trim()) return;
        setRedeeming(true);
        try {
            const token = await user.getIdToken();
            const res = await fetch(`${API_BASE_URL}/api/monkoins`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ action: "redeem", code: promoCode.trim().toUpperCase() }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to redeem");
            setPromoCode("");
            await refreshProfile();
            Alert.alert(tr("Thành công", "Success"), tr("Đã nhận thưởng từ mã khuyến mãi!", "Promo code redeemed!"));
        } catch (err) {
            Alert.alert(tr("Không thể áp dụng mã", "Redeem failed"), err instanceof Error ? err.message : "Error");
        } finally {
            setRedeeming(false);
        }
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }} edges={["top"]}>
            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
                <ArcadeHeader
                    eyebrow={tr("MONKOINS & THÀNH VIÊN", "MONKOINS & MEMBERSHIP")}
                    title={tr("Cửa hàng nâng cấp", "Upgrade Shop")}
                    subtitle={tr("Đổi mã quà tặng, nạp Monkoins và mở khóa VIP / SVIP.", "Redeem gift codes, top up Monkoins, and unlock VIP / SVIP.")}
                    rightSlot={<Coins size={32} color="#f59e0b" />}
                />

                {/* Wallet Card */}
                <ArcadeCard style={{ marginBottom: 16, gap: 10 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                        <View>
                            <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.mutedForeground }}>
                                {tr("SỐ DƯ HIỆN TẠI", "CURRENT BALANCE")}
                            </Text>
                            <Text style={{ fontSize: 28, fontWeight: "900", color: "#f59e0b", marginTop: 2 }}>
                                {(profile?.snowyCoins ?? 0).toLocaleString("vi-VN")} Monkoins
                            </Text>
                        </View>
                        <ArcadeBadge label={(profile?.role || "USER").toUpperCase()} />
                    </View>

                    <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
                        <ArcadeInput
                            value={promoCode}
                            onChangeText={t => setPromoCode(t.toUpperCase())}
                            placeholder={tr("Nhập mã quà tặng MONKO-...", "Enter promo code...")}
                            style={{ flex: 1 }}
                        />
                        <ArcadeButton
                            title={redeeming ? "..." : tr("Nhận", "Redeem")}
                            onPress={handleRedeem}
                            disabled={redeeming}
                            icon={<Gift size={16} color={tokens.primaryForeground} />}
                        />
                    </View>
                </ArcadeCard>

                {/* VIP / SVIP Packages */}
                <Text style={{ fontSize: 17, fontWeight: "900", color: tokens.foreground, marginBottom: 10 }}>
                    {tr("Gói thành viên VIP & SVIP", "VIP & SVIP Memberships")}
                </Text>
                <View style={{ gap: 12, marginBottom: 20 }}>
                    {MEMBERSHIP_TIERS.map(pkg => (
                        <ArcadeCard key={pkg.id} style={{ gap: 10 }}>
                            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                                    <Crown size={20} color={pkg.color} />
                                    <Text style={{ fontSize: 18, fontWeight: "900", color: tokens.foreground }}>
                                        {pkg.tier} · {pkg.days} {tr("ngày", "days")}
                                    </Text>
                                </View>
                                <Text style={{ fontSize: 18, fontWeight: "900", color: pkg.color }}>{pkg.price}</Text>
                            </View>
                            <View style={{ gap: 4 }}>
                                {(language === "vi" ? pkg.perksVi : pkg.perksEn).map(perk => (
                                    <Text key={perk} style={{ fontSize: 13, fontWeight: "600", color: tokens.mutedForeground }}>
                                        • {perk}
                                    </Text>
                                ))}
                            </View>
                            <ArcadeButton
                                title={tr("Đăng ký gói này", "Choose Package")}
                                variant="secondary"
                                onPress={() =>
                                    Alert.alert(
                                        `${pkg.tier} (${pkg.price})`,
                                        tr(
                                            "Vui lòng mở trang Cửa hàng trên web hoặc gửi yêu cầu chuyển khoản để kích hoạt gói tự động.",
                                            "Open the web Shop or submit a QR transfer request to activate this package."
                                        )
                                    )
                                }
                            />
                        </ArcadeCard>
                    ))}
                </View>

                {/* Monkoin Top-up Packs */}
                <Text style={{ fontSize: 17, fontWeight: "900", color: tokens.foreground, marginBottom: 10 }}>
                    {tr("Gói nạp Monkoins", "Monkoin Top-Up Packs")}
                </Text>
                <View style={{ gap: 10 }}>
                    {MONKOIN_PACKS.map(pack => (
                        <ArcadeCard key={pack.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                            <View style={{ gap: 4 }}>
                                <ArcadeBadge label={pack.tag} />
                                <Text style={{ fontSize: 17, fontWeight: "900", color: tokens.foreground, marginTop: 4 }}>
                                    {pack.coins.toLocaleString("vi-VN")} Monkoins
                                </Text>
                            </View>
                            <ArcadeButton
                                title={pack.price}
                                onPress={() =>
                                    Alert.alert(
                                        `${pack.coins} Monkoins`,
                                        tr("Thanh toán QR hỗ trợ qua cổng web hoặc mã quà tặng.", "QR payment is available via the web portal or gift codes.")
                                    )
                                }
                                icon={<Sparkles size={15} color={tokens.primaryForeground} />}
                            />
                        </ArcadeCard>
                    ))}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}
