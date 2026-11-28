/** Language codes the extension may send, with display names for the prompt. */
const LANGUAGE_NAMES: Record<string, string> = {
  ja: "Japanese",
  zh: "Mandarin Chinese (Simplified)",
  "zh-tw": "Mandarin Chinese (Traditional)",
  ko: "Korean",
  es: "Spanish",
  fr: "French",
  de: "German",
  it: "Italian",
  pt: "Portuguese",
  ms: "Malay",
  id: "Indonesian",
  th: "Thai",
  vi: "Vietnamese",
  ta: "Tamil",
  hi: "Hindi",
  ar: "Arabic",
  ru: "Russian",
};

/** Languages whose model answer should come with a romanization. */
const NON_LATIN = new Set(["ja", "zh", "zh-tw", "ko", "th", "ta", "hi", "ar", "ru"]);

export function languageName(code: string): string {
  return LANGUAGE_NAMES[code.toLowerCase()] ?? code;
}

export function needsRomanization(code: string): boolean {
  return NON_LATIN.has(code.toLowerCase());
}

export function romanizationName(code: string): string {
  switch (code.toLowerCase()) {
    case "ja":
      return "romaji";
    case "zh":
    case "zh-tw":
      return "pinyin with tone marks";
    case "ko":
      return "Revised Romanization";
    default:
      return "a standard romanization";
  }
}
