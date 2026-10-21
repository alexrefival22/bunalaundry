"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { applyTheme, readStoredTheme, type ThemeChoice } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Terang", icon: Sun },
  { value: "dark", label: "Gelap", icon: Moon },
  { value: "system", label: "Sistem", icon: Monitor },
];

export function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>("system");

  useEffect(() => {
    setChoice(readStoredTheme());
  }, []);

  const select = (value: ThemeChoice) => {
    setChoice(value);
    applyTheme(value);
  };

  return (
    <div className="flex items-center gap-0.5 rounded-lg p-0.5" style={{ backgroundColor: "rgb(var(--surface-muted))" }}>
      {OPTIONS.map((option) => {
        const Icon = option.icon;
        const active = choice === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => select(option.value)}
            title={`Tema: ${option.label}`}
            aria-label={`Tema: ${option.label}`}
            aria-pressed={active}
            className={cn("rounded-md p-1.5 transition-colors", active ? "shadow-soft" : "text-muted hover:opacity-80")}
            style={active ? { backgroundColor: "rgb(var(--surface))", color: "rgb(var(--brand))" } : undefined}
          >
            <Icon className="h-3.5 w-3.5" />
          </button>
        );
      })}
    </div>
  );
}