/**
 * Theme handling (light / dark / system).
 * The initial theme is applied by an inline script in the root layout so the
 * first paint already has the right colours (no flash of the wrong theme).
 */

export const THEME_STORAGE_KEY = "buna-theme";

export type ThemeChoice = "light" | "dark" | "system";

/** Inline script injected into <head>; runs before React hydrates. */
export const themeInitScript = `(function(){try{
var key=${JSON.stringify(THEME_STORAGE_KEY)};
var stored=localStorage.getItem(key);
var prefersDark=window.matchMedia("(prefers-color-scheme: dark)").matches;
var dark=stored?stored==="dark":prefersDark;
var root=document.documentElement;
root.classList.toggle("dark",dark);
root.dataset.theme=dark?"dark":"light";
}catch(e){}})();`;

export function resolveTheme(choice: ThemeChoice): "light" | "dark" {
  if (choice !== "system") return choice;
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(choice: ThemeChoice): void {
  const dark = resolveTheme(choice) === "dark";
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.dataset.theme = dark ? "dark" : "light";
  try {
    localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    /* storage unavailable - theme simply will not persist */
  }
}

export function readStoredTheme(): ThemeChoice {
  if (typeof window === "undefined") return "system";
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") return stored;
  } catch {
    /* ignore */
  }
  return "system";
}