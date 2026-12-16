import React from "react";
import { Text, View } from "react-native";
import Svg, { Circle, G, Path, Polyline, Rect, Text as SvgText } from "react-native-svg";
import { useApp } from "../contexts/AppContext";

export function MobileBarChart({
    data,
    barColor = "#4318FF",
    height = 150,
}: {
    data: Array<{ label: string; value: number }>;
    barColor?: string;
    height?: number;
}) {
    const { tokens } = useApp();
    if (!data.length) return null;

    const max = Math.max(1, ...data.map(d => d.value));
    const chartWidth = 300;
    const barGap = 10;
    const barWidth = Math.max(14, (chartWidth - barGap * (data.length + 1)) / data.length);

    return (
        <View style={{ alignItems: "center" }}>
            <Svg width="100%" height={height} viewBox={`0 0 ${chartWidth} ${height}`}>
                {data.map((item, idx) => {
                    const barH = Math.max(6, ((item.value / max) * (height - 42)));
                    const x = barGap + idx * (barWidth + barGap);
                    const y = height - 24 - barH;
                    return (
                        <G key={`${item.label}-${idx}`}>
                            <Rect
                                x={x}
                                y={y}
                                width={barWidth}
                                height={barH}
                                rx={5}
                                fill={barColor}
                            />
                            <SvgText
                                x={x + barWidth / 2}
                                y={y - 5}
                                fontSize={10}
                                fontWeight="bold"
                                fill={tokens.foreground}
                                textAnchor="middle"
                            >
                                {item.value}
                            </SvgText>
                            <SvgText
                                x={x + barWidth / 2}
                                y={height - 6}
                                fontSize={10}
                                fill={tokens.mutedForeground}
                                textAnchor="middle"
                            >
                                {item.label}
                            </SvgText>
                        </G>
                    );
                })}
            </Svg>
        </View>
    );
}

export function MobileLineChart({
    data,
    lineColor = "#0ea5e9",
    height = 140,
}: {
    data: Array<{ label: string; value: number }>;
    lineColor?: string;
    height?: number;
}) {
    const { tokens } = useApp();
    if (data.length < 2) return null;

    const max = Math.max(1, ...data.map(d => d.value));
    const width = 300;
    const padX = 16;
    const padTop = 18;
    const padBottom = 24;
    const usableW = width - padX * 2;
    const usableH = height - padTop - padBottom;

    const points = data.map((d, idx) => {
        const x = padX + (idx / (data.length - 1)) * usableW;
        const y = padTop + usableH - (d.value / max) * usableH;
        return { x, y, ...d };
    });

    const polylinePoints = points.map(p => `${p.x},${p.y}`).join(" ");

    return (
        <View style={{ alignItems: "center" }}>
            <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
                <Polyline
                    fill="none"
                    stroke={lineColor}
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={polylinePoints}
                />
                {points.map((p, idx) => (
                    <G key={`${p.label}-${idx}`}>
                        <Circle cx={p.x} cy={p.y} r={4} fill={lineColor} />
                        <SvgText
                            x={p.x}
                            y={height - 5}
                            fontSize={9}
                            fill={tokens.mutedForeground}
                            textAnchor="middle"
                        >
                            {p.label}
                        </SvgText>
                    </G>
                ))}
            </Svg>
        </View>
    );
}

export function MobileDonutChart({
    slices,
    size = 136,
}: {
    slices: Array<{ label: string; value: number; color: string }>;
    size?: number;
}) {
    const { tokens } = useApp();
    const total = slices.reduce((s, x) => s + x.value, 0);
    const radius = size * 0.38;
    const cx = size / 2;
    const cy = size / 2;

    let startAngle = -Math.PI / 2;

    const describeArc = (start: number, end: number) => {
        const x1 = cx + radius * Math.cos(start);
        const y1 = cy + radius * Math.sin(start);
        const x2 = cx + radius * Math.cos(end);
        const y2 = cy + radius * Math.sin(end);
        const largeArc = end - start > Math.PI ? 1 : 0;
        return `M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`;
    };

    return (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <Svg width={size} height={size}>
                {total === 0 ? (
                    <Circle cx={cx} cy={cy} r={radius} stroke={tokens.muted} strokeWidth={16} fill="none" />
                ) : (
                    slices.map((slice, idx) => {
                        if (slice.value <= 0) return null;
                        const angle = (slice.value / total) * Math.PI * 2;
                        const endAngle = startAngle + (angle >= Math.PI * 2 ? Math.PI * 1.999 : angle);
                        const d = describeArc(startAngle, endAngle);
                        startAngle += angle;
                        return (
                            <Path
                                key={`${slice.label}-${idx}`}
                                d={d}
                                stroke={slice.color}
                                strokeWidth={16}
                                fill="none"
                                strokeLinecap="butt"
                            />
                        );
                    })
                )}
            </Svg>
            <View style={{ flex: 1, gap: 6 }}>
                {slices.map(slice => {
                    const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
                    return (
                        <View key={slice.label} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: slice.color }} />
                                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>{slice.label}</Text>
                            </View>
                            <Text style={{ fontSize: 12, fontWeight: "900", color: tokens.mutedForeground }}>
                                {slice.value} ({pct}%)
                            </Text>
                        </View>
                    );
                })}
            </View>
        </View>
    );
}
