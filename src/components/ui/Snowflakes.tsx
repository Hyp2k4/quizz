"use client";

import { useEffect, useState } from "react";

interface Flake {
  id: number;
  left: string;
  size: number;
  animationDuration: string;
  animationDelay: string;
  opacity: number;
}

const DETERMINISTIC_FLAKES: Flake[] = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  left: `${(i * 4.17 + (i % 3) * 1.8) % 98}%`,
  size: 4 + (i % 4),
  animationDuration: `${5 + (i % 5) * 1.1}s`,
  animationDelay: `-${((i * 1.37) % 5).toFixed(2)}s`,
  opacity: 0.25 + (i % 5) * 0.1,
}));

export function Snowflakes() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  if (!mounted) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-40 overflow-hidden" aria-hidden="true">
      {DETERMINISTIC_FLAKES.map((flake) => (
        <div
          key={flake.id}
          className="absolute top-[-10%] rounded-full bg-white blur-[1px] animate-snow"
          style={{
            left: flake.left,
            width: `${flake.size}px`,
            height: `${flake.size}px`,
            opacity: flake.opacity,
            animationDuration: flake.animationDuration,
            animationDelay: flake.animationDelay,
          }}
        />
      ))}
    </div>
  );
}
