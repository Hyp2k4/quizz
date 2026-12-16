import React from "react";
import {
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    TextInputProps,
    View,
    ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useApp } from "../contexts/AppContext";
import { LustioMascot } from "./LustioMascot";

export function HorizonStrip() {
    const { tokens } = useApp();
    return (
        <View style={styles.horizonStrip}>
            <View style={{ flex: 1, backgroundColor: tokens.heroTop }} />
            <View style={{ flex: 1, backgroundColor: tokens.horizon2 }} />
            <View style={{ flex: 1, backgroundColor: tokens.horizon3 }} />
            <View style={{ flex: 1, backgroundColor: tokens.horizonBase }} />
        </View>
    );
}

export function ArcadeCard({
    children,
    style,
}: {
    children: React.ReactNode;
    style?: ViewStyle;
}) {
    const { tokens } = useApp();
    return (
        <View
            style={[
                styles.card,
                {
                    backgroundColor: tokens.card,
                    borderColor: tokens.border,
                    shadowColor: tokens.border,
                },
                style,
            ]}
        >
            {children}
        </View>
    );
}

export function ArcadeButton({
    title,
    onPress,
    variant = "primary",
    icon,
    disabled,
    style,
}: {
    title: string;
    onPress: () => void;
    variant?: "primary" | "secondary" | "outline" | "destructive";
    icon?: React.ReactNode;
    disabled?: boolean;
    style?: ViewStyle;
}) {
    const { tokens } = useApp();
    const bg =
        variant === "primary"
            ? tokens.primary
            : variant === "secondary"
              ? tokens.secondary
              : variant === "destructive"
                ? "#dc2626"
                : tokens.card;
    const fg =
        variant === "primary"
            ? tokens.primaryForeground
            : variant === "secondary"
              ? tokens.secondaryForeground
              : variant === "destructive"
                ? "#ffffff"
                : tokens.foreground;

    return (
        <Pressable
            disabled={disabled}
            onPress={onPress}
            style={({ pressed }) => [
                styles.button,
                {
                    backgroundColor: bg,
                    borderColor: tokens.border,
                    opacity: disabled ? 0.5 : 1,
                    transform: [{ translateY: pressed ? 2 : 0 }],
                    borderBottomWidth: pressed ? 2 : 5,
                },
                style,
            ]}
        >
            {icon}
            <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
        </Pressable>
    );
}

export function ArcadeBadge({
    label,
    color,
    bgColor,
}: {
    label: string;
    color?: string;
    bgColor?: string;
}) {
    const { tokens } = useApp();
    return (
        <View
            style={[
                styles.badge,
                {
                    backgroundColor: bgColor || `${tokens.primary}20`,
                    borderColor: tokens.border,
                },
            ]}
        >
            <Text style={[styles.badgeText, { color: color || tokens.primary }]}>
                {label}
            </Text>
        </View>
    );
}

export function ArcadeInput(props: TextInputProps) {
    const { tokens } = useApp();
    return (
        <TextInput
            placeholderTextColor={tokens.mutedForeground}
            {...props}
            style={[
                styles.input,
                {
                    backgroundColor: tokens.background,
                    borderColor: tokens.border,
                    color: tokens.foreground,
                },
                props.style,
            ]}
        />
    );
}

export function ArcadeHeader({
    eyebrow,
    title,
    subtitle,
    rightSlot,
}: {
    eyebrow?: string;
    title: string;
    subtitle?: string;
    rightSlot?: React.ReactNode;
}) {
    const { tokens } = useApp();
    return (
        <ArcadeCard style={{ overflow: "hidden", padding: 0, marginBottom: 16 }}>
            <View style={{ padding: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <View style={{ flex: 1 }}>
                    {eyebrow && <ArcadeBadge label={eyebrow} />}
                    <Text style={{ fontSize: 24, fontWeight: "900", color: tokens.foreground, marginTop: eyebrow ? 8 : 0 }}>
                        {title}
                    </Text>
                    {subtitle && (
                        <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.mutedForeground, marginTop: 4 }}>
                            {subtitle}
                        </Text>
                    )}
                </View>
                {rightSlot}
            </View>
            <HorizonStrip />
        </ArcadeCard>
    );
}

export function WinterHero({
    title,
    subtitle,
    badge,
    children,
}: {
    title: string;
    subtitle: string;
    badge?: string;
    children?: React.ReactNode;
}) {
    const { tokens } = useApp();
    return (
        <View style={[styles.heroContainer, { borderColor: tokens.border }]}>
            <LinearGradient colors={[tokens.heroTop, tokens.heroMid]} style={styles.heroGradient}>
                <View style={styles.heroRow}>
                    <View style={{ flex: 1 }}>
                        {badge && (
                            <View style={styles.heroPill}>
                                <Text style={styles.heroPillText}>{badge}</Text>
                            </View>
                        )}
                        <Text style={styles.heroTitle}>{title}</Text>
                        <Text style={styles.heroSub}>{subtitle}</Text>
                    </View>
                    <View style={styles.mascotBox}>
                        <LustioMascot size={62} mood="happy" />
                    </View>
                </View>
                {children}
            </LinearGradient>
            <View style={{ height: 5, backgroundColor: tokens.horizon1 }} />
            <View style={{ height: 5, backgroundColor: tokens.horizon2 }} />
            <View style={{ height: 5, backgroundColor: tokens.horizon3 }} />
            <View style={{ height: 8, backgroundColor: tokens.horizonBase }} />
        </View>
    );
}

const styles = StyleSheet.create({
    horizonStrip: {
        height: 6,
        flexDirection: "row",
        width: "100%",
    },
    card: {
        borderWidth: 2,
        borderBottomWidth: 5,
        borderRadius: 20,
        padding: 16,
    },
    button: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        borderWidth: 2,
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 16,
    },
    buttonText: {
        fontSize: 14,
        fontWeight: "800",
    },
    badge: {
        alignSelf: "flex-start",
        borderRadius: 999,
        borderWidth: 1.5,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    badgeText: {
        fontSize: 10,
        fontWeight: "900",
        textTransform: "uppercase",
        letterSpacing: 0.6,
    },
    input: {
        borderWidth: 2,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 11,
        fontSize: 14,
        fontWeight: "600",
    },
    heroContainer: {
        borderWidth: 2,
        borderBottomWidth: 6,
        borderRadius: 24,
        overflow: "hidden",
        marginBottom: 16,
    },
    heroGradient: {
        padding: 20,
    },
    heroRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },
    heroPill: {
        alignSelf: "flex-start",
        backgroundColor: "rgba(255,255,255,0.2)",
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        marginBottom: 8,
    },
    heroPillText: {
        color: "#ffffff",
        fontSize: 11,
        fontWeight: "900",
        letterSpacing: 0.6,
    },
    heroTitle: {
        color: "#ffffff",
        fontSize: 24,
        fontWeight: "900",
        lineHeight: 30,
    },
    heroSub: {
        color: "rgba(255,255,255,0.9)",
        fontSize: 13,
        fontWeight: "600",
        marginTop: 6,
        lineHeight: 19,
    },
    mascotBox: {
        backgroundColor: "rgba(255,255,255,0.18)",
        borderRadius: 20,
        padding: 10,
        borderWidth: 1.5,
        borderColor: "rgba(255,255,255,0.35)",
    },
});
