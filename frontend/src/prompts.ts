/** The bundled prompt bank, so only grading needs the network. */
import bank from "./prompts.json";

export type Lang = "ja" | "zh";

export interface Prompt {
  id: string;
  icon: string;
  situation: string;
  referenceAnswer: string;
}

export const LANGUAGES: Record<Lang, { name: string; speech: string; placeholder: string }> = {
  ja: { name: "Japanese", speech: "ja-JP", placeholder: "日本語で答えてください…" },
  zh: { name: "Mandarin", speech: "zh-CN", placeholder: "请用中文回答…" },
};

export const PROMPTS: Record<Lang, Prompt[]> = bank;

/**
 * Picks the next prompt: unseen ones first, never the one just shown.
 * `random` is injectable so tests are deterministic.
 */
export function pickPrompt(
  prompts: Prompt[],
  seen: string[],
  currentId?: string,
  random: () => number = Math.random,
): Prompt {
  const others = prompts.filter((p) => p.id !== currentId);
  const unseen = others.filter((p) => !seen.includes(p.id));
  const pool = unseen.length ? unseen : others.length ? others : prompts;
  return pool[Math.floor(random() * pool.length)];
}
