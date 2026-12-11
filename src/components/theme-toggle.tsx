"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  const toggle = () => {
    const root = document.documentElement;
    const current =
      root.dataset.theme ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = current === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {}
    window.dispatchEvent(new Event("themechange"));
  };

  return (
    <button
      type="button"
      onClick={toggle}
      className="rounded-lg p-2 text-ink-3 hover:bg-surface-2 hover:text-ink"
      title="Changer de thème"
      aria-label="Changer de thème"
    >
      <Moon size={17} className="dark-hidden" />
      <Sun size={17} className="light-hidden" />
    </button>
  );
}
