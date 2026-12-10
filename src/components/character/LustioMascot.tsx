"use client";

interface LustioMascotProps {
    className?: string;
    mood?: "happy" | "curious" | "music" | "support" | "anonymous";
    costume?: "crown" | "scarf" | "wizard" | "ninja" | null;
}

export function LustioMascot({ className = "", mood = "happy", costume = null }: LustioMascotProps) {
    const accessory = mood === "anonymous"
        ? (
            <g>
                <rect x="25" y="20" width="50" height="22" rx="8" fill="#171a2b" stroke="#31375b" strokeWidth="4" />
                <rect x="32" y="27" width="36" height="8" rx="2" fill="#31375b" />
                <rect x="37" y="47" width="26" height="5" rx="2" fill="#31375b" />
                <path d="M33 30h34" stroke="#f2cf58" strokeWidth="3" strokeDasharray="5 4" />
            </g>
        )
        : mood === "music"
        ? (
            <g>
                <path d="M34 29h34v7H34z" fill="#f2cf58" stroke="#31375b" strokeWidth="4" />
                <path d="M62 22h7v28h-7z" fill="#f2cf58" stroke="#31375b" strokeWidth="4" />
                <circle cx="43" cy="67" r="4" fill="#31375b" />
            </g>
        )
        : mood === "support"
            ? (
                <g>
                    <rect x="61" y="18" width="20" height="16" rx="2" fill="#fff7dc" stroke="#31375b" strokeWidth="4" />
                    <path d="M67 34v8h8v-8" fill="#fff7dc" stroke="#31375b" strokeWidth="4" />
                </g>
            )
            : mood === "curious"
                ? <path d="M72 27h10v10H72z" fill="#ef4444" stroke="#31375b" strokeWidth="4" />
                : <path d="M32 24h36v8H32z" fill="#ef4444" stroke="#31375b" strokeWidth="4" />;

    return (
        <svg
            viewBox="0 0 100 100"
            aria-label="Lustio mascot"
            role="img"
            className={className}
            shapeRendering="crispEdges"
        >
            <path d="M28 58c-12 2-18 12-16 24 2 11 12 16 20 12l6-13z" fill="#7a4a35" stroke="#31375b" strokeWidth="4" strokeLinejoin="round" />
            <circle cx="16" cy="50" r="11" fill="#a86f4f" stroke="#31375b" strokeWidth="4" />
            <circle cx="84" cy="50" r="11" fill="#a86f4f" stroke="#31375b" strokeWidth="4" />
            <circle cx="16" cy="50" r="5" fill="#d8a47f" />
            <circle cx="84" cy="50" r="5" fill="#d8a47f" />
            <rect x="24" y="58" width="52" height="34" rx="13" fill="#5c94fc" stroke="#31375b" strokeWidth="4" />
            <rect x="30" y="88" width="14" height="9" rx="3" fill="#31375b" />
            <rect x="56" y="88" width="14" height="9" rx="3" fill="#31375b" />
            <rect x="20" y="28" width="60" height="44" rx="22" fill="#8a563f" stroke="#31375b" strokeWidth="4" />
            <rect x="29" y="36" width="42" height="31" rx="15" fill="#d8a47f" stroke="#31375b" strokeWidth="3" />
            <circle cx="40" cy="48" r="4" fill="#31375b" />
            <circle cx="60" cy="48" r="4" fill="#31375b" />
            <circle cx="41" cy="47" r="1" fill="#fff" />
            <circle cx="61" cy="47" r="1" fill="#fff" />
            <path d="M43 59c4 5 10 5 14 0" fill="none" stroke="#31375b" strokeWidth="3" strokeLinecap="round" />
            <circle cx="50" cy="55" r="3" fill="#ef4444" stroke="#31375b" strokeWidth="2" />
            <rect x="16" y="67" width="12" height="18" rx="6" fill="#d8a47f" stroke="#31375b" strokeWidth="4" />
            <rect x="72" y="67" width="12" height="18" rx="6" fill="#d8a47f" stroke="#31375b" strokeWidth="4" />
            <path d="M36 72c6 8 22 8 28 0" fill="none" stroke="#f2cf58" strokeWidth="7" strokeLinecap="round" />
            <circle cx="50" cy="78" r="9" fill="#f2cf58" stroke="#31375b" strokeWidth="4" />
            <circle cx="50" cy="78" r="4" fill="#ef4444" />
            {costume === "crown" && (
                <g>
                    <path d="M34 28l5-14 9 10 7-12 9 12 6-9-2 18z" fill="#f2cf58" stroke="#31375b" strokeWidth="4" strokeLinejoin="round" />
                    <rect x="35" y="29" width="30" height="7" rx="2" fill="#f2cf58" stroke="#31375b" strokeWidth="3" />
                </g>
            )}
            {costume === "scarf" && (
                <g>
                    <rect x="31" y="66" width="38" height="8" rx="4" fill="#ef4444" stroke="#31375b" strokeWidth="3" />
                    <path d="M60 72l10 18-12-2z" fill="#ef4444" stroke="#31375b" strokeWidth="3" />
                </g>
            )}
            {costume === "wizard" && (
                <g>
                    <path d="M30 31l20-26 20 26z" fill="#6879f2" stroke="#31375b" strokeWidth="4" strokeLinejoin="round" />
                    <circle cx="50" cy="16" r="4" fill="#f2cf58" stroke="#31375b" strokeWidth="2" />
                    <path d="M20 86c16-8 44-8 60 0v12H20z" fill="#6879f2" stroke="#31375b" strokeWidth="4" />
                </g>
            )}
            {costume === "ninja" && (
                <g>
                    <rect x="24" y="39" width="52" height="20" rx="8" fill="#171a2b" stroke="#31375b" strokeWidth="4" />
                    <rect x="36" y="45" width="28" height="6" rx="2" fill="#fff" />
                    <rect x="42" y="45" width="16" height="6" fill="#31375b" />
                </g>
            )}
            {accessory}
        </svg>
    );
}
