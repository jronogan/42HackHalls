import type { GradeRequest, GradeResponse } from "./schema";

/** Lowercase and strip spaces/punctuation (ASCII and CJK) for a rough comparison. */
function simplify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[\s\p{P}\p{S}]/gu, "");
}

/** Used for empty answers, so we don't spend an API call. */
export function emptyAnswerGrade(req: GradeRequest): GradeResponse {
  return {
    verdict: "incorrect",
    modelAnswer: req.referenceAnswer,
    romanization: "",
    notes: [],
    errorTags: [],
    detailed: "Have a go, even a rough attempt. You learn the most from answers that are almost right.",
    encouragement: "Give it a try. Mistakes are how this works.",
  };
}

/**
 * Used when Claude can't be reached or returns something unusable twice.
 * The extension should show a small "tutor unavailable" banner when source === "fallback".
 */
export function fallbackGrade(req: GradeRequest): GradeResponse {
  const matches = req.referenceAnswer !== "" && simplify(req.answer) === simplify(req.referenceAnswer);
  return {
    verdict: matches ? "correct" : "almost",
    modelAnswer: req.referenceAnswer,
    romanization: "",
    notes: matches
      ? []
      : [
          {
            type: "meaning",
            issue: "The AI tutor is unavailable right now, so this answer wasn't checked in detail.",
            fix: req.referenceAnswer,
            why: "Compare your answer with this example answer.",
          },
        ],
    errorTags: [],
    detailed: "Detailed feedback is temporarily unavailable. Your answer was compared with the example answer only.",
    encouragement: matches ? "Matches the example answer exactly." : "Compare with the example and try the next one.",
  };
}

/** Fixed response for GRADER_MODE=mock, so the extension team can build before the key is set up. */
export function mockGrade(req: GradeRequest): GradeResponse {
  if (req.lang === "ja") {
    return {
      verdict: "almost",
      modelAnswer: "すみません、これは注文したものと違います。",
      romanization: "Sumimasen, kore wa chuumon shita mono to chigaimasu.",
      notes: [
        {
          type: "tone",
          issue: "違うよ is casual, which can sound blunt with staff.",
          fix: "違います",
          why: "Use the polite -masu form with people you don't know.",
        },
      ],
      errorTags: ["formality"],
      detailed:
        "Your meaning is clear, but 違うよ is how you'd speak to a friend. With a barista, the polite form 違います sounds respectful, and starting with すみません softens it further.",
      encouragement: "Nearly there. Just make it polite.",
    };
  }
  return {
    verdict: "almost",
    modelAnswer: req.referenceAnswer || "(model answer)",
    romanization: "",
    notes: [
      {
        type: "grammar",
        issue: "Mock note: this is a fixed test response.",
        fix: req.referenceAnswer || "(fix)",
        why: "Set GRADER_MODE=live to get real grading.",
      },
    ],
    errorTags: ["verb_form"],
    detailed: "This is a mock response from the backend, used while the real grader is being set up.",
    encouragement: "Mock mode is working.",
  };
}
