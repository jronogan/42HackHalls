/** The bundled prompt bank, so only grading needs the network. */
import bank from "./prompts.json";

export type Lang = "ja" | "zh" | "ko" | "th" | "fr";

export interface Prompt {
  id: string;
  icon: string;
  situation: string;
  referenceAnswer: string;
  /** Pronunciation in Latin letters (romaji, pinyin). Optional; shown in demo mode. */
  romanization?: string;
}

interface Language {
  name: string;
  flag: string;
  /** Locale for read-aloud, speech recognition and the HTML lang attribute. */
  speech: string;
  placeholder: string;
  /** Whether separate phrases need a space between them. */
  spaced: boolean;
}

export const LANGUAGES: Record<Lang, Language> = {
  ja: { name: "Japanese", flag: "🇯🇵", speech: "ja-JP", placeholder: "日本語で答えてください…", spaced: false },
  zh: { name: "Mandarin", flag: "🇨🇳", speech: "zh-CN", placeholder: "请用中文回答…", spaced: false },
  ko: { name: "Korean", flag: "🇰🇷", speech: "ko-KR", placeholder: "한국어로 대답해 보세요…", spaced: true },
  th: { name: "Thai", flag: "🇹🇭", speech: "th-TH", placeholder: "ตอบเป็นภาษาไทย…", spaced: false },
  fr: { name: "French", flag: "🇫🇷", speech: "fr-FR", placeholder: "Répondez en français…", spaced: true },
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
