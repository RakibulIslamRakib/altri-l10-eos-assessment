"use client";

import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

function getSystemIsDark(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyScheme(stored: string | null) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", stored ?? "light dark");
  }
  const isDark = stored ? stored === "dark" : getSystemIsDark();
  document.documentElement.classList.toggle("dark", isDark);
}

export function ThemeToggle() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const sync = () => {
      let stored: string | null = null;
      try {
        stored = localStorage.getItem("color-scheme");
      } catch {}
      applyScheme(stored);
      setIsDark(stored ? stored === "dark" : getSystemIsDark());
    };

    sync();

    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onMediaChange = () => {
      let stored: string | null = null;
      try {
        stored = localStorage.getItem("color-scheme");
      } catch {}
      if (!stored) {
        applyScheme(null);
        setIsDark(mql.matches);
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === "color-scheme") sync();
    };

    mql.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
    return () => {
      mql.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const handleToggle = () => {
    const systemDark = getSystemIsDark();
    const targetDark = !isDark;
    const targetScheme = targetDark ? "dark" : "light";

    let nextStored: string | null = null;
    if (targetDark !== systemDark) {
      nextStored = targetScheme;
    }

    try {
      if (nextStored) {
        localStorage.setItem("color-scheme", nextStored);
      } else {
        localStorage.removeItem("color-scheme");
      }
    } catch {}

    applyScheme(nextStored);
    setIsDark(targetDark);
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
    >
      {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-600" />}
    </button>
  );
}
