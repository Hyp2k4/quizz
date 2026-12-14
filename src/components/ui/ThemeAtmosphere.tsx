"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_THEME_TEMPLATE, isThemeTemplateId, type ThemeTemplateId } from "@/lib/themes";

interface ParticleSpec {
  id: number;
  left: string;
  top: string;
  size: number;
  duration: string;
  delay: string;
  opacity: number;
  kind: "dot" | "diamond" | "ring";
}

const AMBIENT_PARTICLES: ParticleSpec[] = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${(i * 5.7 + (i % 4) * 2.1) % 96 + 2}%`,
  top: `${(i * 11.3 + (i % 3) * 7) % 88 + 6}%`,
  size: 5 + (i % 4) * 2,
  duration: `${6 + (i % 5) * 1.6}s`,
  delay: `-${((i * 1.4) % 6).toFixed(2)}s`,
  opacity: 0.14 + (i % 4) * 0.05,
  kind: i % 3 === 0 ? "diamond" : i % 3 === 1 ? "ring" : "dot",
}));

const subscribeTheme = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme-template", "class"],
  });
  return () => observer.disconnect();
};

const getThemeSnapshot = (): ThemeTemplateId => {
  const tpl = document.documentElement.getAttribute("data-theme-template");
  return isThemeTemplateId(tpl) ? tpl : DEFAULT_THEME_TEMPLATE;
};

export function ThemeAtmosphere() {
  const themeTemplate = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    () => DEFAULT_THEME_TEMPLATE
  );

  // Minimal Zinc intentionally stays ultra-clean without ambient particles
  if (themeTemplate === "shadcn") return null;

  const isOcean = themeTemplate === "ocean";
  const isWarmFloral = themeTemplate === "rose-pine" || themeTemplate === "catppuccin";
  const isCyber = themeTemplate === "tokyo-night" || themeTemplate === "dracula";

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Subtle top ambient radial glow */}
      <div
        className="absolute -top-36 left-1/2 h-[420px] w-[min(92vw,960px)] -translate-x-1/2 rounded-full opacity-35 blur-3xl transition-colors duration-500"
        style={{
          background:
            "radial-gradient(circle, rgba(var(--primary), 0.18) 0%, rgba(var(--secondary), 0.14) 45%, transparent 75%)",
        }}
      />

      {/* Floating decorative motes */}
      {AMBIENT_PARTICLES.map((p) => {
        const useAccent = p.id % 2 === 0;
        const color = useAccent ? "rgb(var(--primary))" : "rgb(var(--secondary))";

        if (isOcean || p.kind === "ring") {
          return (
            <span
              key={p.id}
              className="ambient-mote absolute rounded-full border-2"
              style={{
                left: p.left,
                top: p.top,
                width: `${p.size + 4}px`,
                height: `${p.size + 4}px`,
                borderColor: color,
                opacity: p.opacity,
                animationDuration: p.duration,
                animationDelay: p.delay,
              }}
            />
          );
        }

        if (p.kind === "diamond" || isCyber) {
          return (
            <span
              key={p.id}
              className="ambient-mote absolute rotate-45 rounded-[2px]"
              style={{
                left: p.left,
                top: p.top,
                width: `${p.size}px`,
                height: `${p.size}px`,
                backgroundColor: color,
                opacity: p.opacity,
                animationDuration: p.duration,
                animationDelay: p.delay,
              }}
            />
          );
        }

        return (
          <span
            key={p.id}
            className={`ambient-mote absolute ${isWarmFloral ? "rounded-tl-full rounded-br-full" : "rounded-full"}`}
            style={{
              left: p.left,
              top: p.top,
              width: `${p.size}px`,
              height: `${p.size}px`,
              backgroundColor: color,
              opacity: p.opacity,
              animationDuration: p.duration,
              animationDelay: p.delay,
            }}
          />
        );
      })}
    </div>
  );
}
