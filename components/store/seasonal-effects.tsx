"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { calendarSeason, type Season } from "@/lib/seasonal-effects";
import { useStore } from "./store-context";
import styles from "./seasonal-effects.module.css";

const particles = Array.from({ length: 28 }, (_, index) => {
  const duration = 12 + (index * 7) % 15;
  return {
    left: `${(index * 37) % 100}%`,
    "--particle-size": `${4 + (index * 5) % 8}px`,
    animationDuration: `${duration}s`,
    animationDelay: `-${((index * 13) % 28) * duration / 28}s`,
    "--drift": `${(index * 11) % 20 - 10}vw`,
  } as CSSProperties;
});

export function SeasonalEffects() {
  const { seasonalEffect } = useStore();
  const pathname = usePathname();
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const automatic = seasonalEffect === "auto" && !isAdmin;
  const [season, setSeason] = useState<Season | null>(null);

  useEffect(() => {
    if (!automatic) return;
    const refresh = () => setSeason(calendarSeason(new Date()));
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [automatic]);

  const effect = automatic ? season : seasonalEffect;
  if (isAdmin || !effect || effect === "off" || effect === "auto") return null;

  return (
    <div className={styles.overlay} data-season={effect} aria-hidden="true">
      {particles.map((style, index) => <span key={index} className={styles.particle} style={style} />)}
    </div>
  );
}
