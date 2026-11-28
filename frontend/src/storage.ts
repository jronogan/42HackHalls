/**
 * Settings and progress, kept in chrome.storage.local.
 * Falls back to localStorage so dist/newtab.html also works in a normal browser tab.
 */
import type { Level } from "../../backend/shared/api-types";
import { emptyProgress, type Progress } from "./progress";
import type { Lang } from "./prompts";

export type Theme = "system" | "light" | "dark";

export type Plan = "free" | "pro";

export interface Settings {
  lang: Lang;
  level: Level;
  theme: Theme;
  muted: boolean;
  plan: Plan;
  onboarded: boolean;
}

export interface State {
  installId: string;
  settings: Settings;
  progress: Progress;
}

const KEY = "tutorState";

const hasChromeStorage = () => typeof chrome !== "undefined" && !!chrome.storage?.local;

async function read(): Promise<Partial<State>> {
  if (hasChromeStorage()) {
    return ((await chrome.storage.local.get(KEY))[KEY] as Partial<State> | undefined) ?? {};
  }
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<State>;
  } catch {
    return {};
  }
}

async function write(state: State): Promise<void> {
  if (hasChromeStorage()) await chrome.storage.local.set({ [KEY]: state });
  else localStorage.setItem(KEY, JSON.stringify(state));
}

/** Fills in anything missing, so older saved data keeps working after an update. */
function withDefaults(saved: Partial<State>): State {
  return {
    installId: saved.installId ?? crypto.randomUUID(),
    settings: {
      lang: "ja",
      level: "beginner",
      theme: "system",
      muted: false,
      plan: "free",
      onboarded: false,
      ...saved.settings,
    },
    progress: { ...emptyProgress(), ...saved.progress },
  };
}

export async function loadState(): Promise<State> {
  const saved = await read();
  const state = withDefaults(saved);
  if (!saved.installId) await write(state);
  return state;
}

/** Re-reads before writing, so several open tabs don't overwrite each other's progress. */
export async function updateState(change: (state: State) => void): Promise<State> {
  const state = withDefaults(await read());
  change(state);
  await write(state);
  return state;
}

/** Runs `listener` when another tab changes the saved state. */
export function onExternalChange(listener: () => void): void {
  if (hasChromeStorage()) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes[KEY]) listener();
    });
  } else {
    window.addEventListener("storage", (e) => {
      if (e.key === KEY) listener();
    });
  }
}
