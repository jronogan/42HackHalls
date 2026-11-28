/** Loaded in <head> so a dark-mode user never sees a white flash. */
import type { Theme } from "./storage";
import { applyTheme, THEME_KEY } from "./theme";

applyTheme((localStorage.getItem(THEME_KEY) as Theme | null) ?? "system");
