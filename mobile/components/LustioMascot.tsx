import React from "react";
import Svg, { Rect } from "react-native-svg";

interface LustioMascotProps {
    size?: number;
    mood?: "happy" | "cool" | "excited";
}

export function LustioMascot({ size = 56, mood = "happy" }: LustioMascotProps) {
    return (
        <Svg width={size} height={size} viewBox="0 0 16 16">
            {/* Ears */}
            <Rect x={1} y={5} width={2} height={4} fill="#8d5524" />
            <Rect x={13} y={5} width={2} height={4} fill="#8d5524" />
            <Rect x={1} y={6} width={1} height={2} fill="#f1c27d" />
            <Rect x={14} y={6} width={1} height={2} fill="#f1c27d" />

            {/* Head */}
            <Rect x={3} y={2} width={10} height={10} fill="#8d5524" />
            <Rect x={5} y={1} width={6} height={1} fill="#8d5524" />

            {/* Face mask */}
            <Rect x={4} y={4} width={8} height={4} fill="#f1c27d" />
            <Rect x={4} y={8} width={8} height={4} fill="#ffdbac" />

            {/* Eyes */}
            {mood === "cool" ? (
                <>
                    <Rect x={4} y={5} width={3} height={2} fill="#181c37" />
                    <Rect x={9} y={5} width={3} height={2} fill="#181c37" />
                    <Rect x={7} y={5} width={2} height={1} fill="#181c37" />
                </>
            ) : (
                <>
                    <Rect x={5} y={5} width={2} height={2} fill="#181c37" />
                    <Rect x={9} y={5} width={2} height={2} fill="#181c37" />
                    <Rect x={5} y={5} width={1} height={1} fill="#ffffff" />
                    <Rect x={9} y={5} width={1} height={1} fill="#ffffff" />
                </>
            )}

            {/* Nose & Smile */}
            <Rect x={7} y={8} width={2} height={1} fill="#5c3317" />
            {mood === "excited" ? (
                <Rect x={6} y={10} width={4} height={2} fill="#ef4444" />
            ) : (
                <Rect x={6} y={10} width={4} height={1} fill="#5c3317" />
            )}

            {/* Scarf / Collar */}
            <Rect x={4} y={12} width={8} height={2} fill="#ef4444" />
            <Rect x={6} y={13} width={4} height={2} fill="#f5cb54" />
        </Svg>
    );
}
