import type { Theme } from "./storage";

/** Mirrored in localStorage because it can be read before the page first paints. */
export const THEME_KEY = "tutorTheme";

export function applyTheme(theme: Theme): void {
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  localStorage.setItem(THEME_KEY, theme);
}
