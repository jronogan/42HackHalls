/** Offline tests for the logic that has no DOM. Run with: npm test */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import type { GradeResult } from "../../backend/shared/api-types";
import { demoGrade, normalizeBaseUrl } from "../src/api";
import { answeredToday, currentStreak, emptyProgress, level, recordAnswer, topWeakSpots } from "../src/progress";
import { LANGUAGES, pickPrompt, PROMPTS } from "../src/prompts";
import { appendTranscript, errorMessage } from "../src/voice";

const result = (over: Partial<GradeResult> = {}): GradeResult => ({
  verdict: "correct",
  modelAnswer: "",
  romanization: "",
  notes: [],
  errorTags: [],
  detailed: "",
  encouragement: "",
  source: "claude",
  latencyMs: 1,
  ...over,
});
const day = (n: number) => new Date(2026, 10, n, 12);

test("streak grows on consecutive days, once per day", () => {
  let p = recordAnswer(emptyProgress(), "a", result(), day(27)).progress;
  p = recordAnswer(p, "b", result(), day(27)).progress;
  assert.equal(p.streak, 1);
  p = recordAnswer(p, "c", result(), day(28)).progress;
  assert.equal(p.streak, 2);
});

test("streak survives until the end of the next day, then resets", () => {
  const p = recordAnswer(emptyProgress(), "a", result(), day(26)).progress;
  assert.equal(currentStreak(p, day(27)), 1);
  assert.equal(currentStreak(p, day(28)), 0);
  assert.equal(recordAnswer(p, "b", result(), day(28)).progress.streak, 1);
});

test("daily goal is reported only on the third answer, and resets next day", () => {
  let p = emptyProgress();
  const reached = [1, 2, 3, 4].map((i) => {
    const r = recordAnswer(p, `p${i}`, result(), day(28));
    p = r.progress;
    return r.goalReached;
  });
  assert.deepEqual(reached, [false, false, true, false]);
  assert.equal(answeredToday(p, day(29)), 0);
});

test("XP and weak spots follow the grade", () => {
  const r = recordAnswer(emptyProgress(), "a", result({ verdict: "almost", errorTags: ["particle"] }), day(28));
  assert.equal(r.xpGained, 10);
  assert.deepEqual(topWeakSpots(r.progress), [["particle", 1]]);
  assert.deepEqual(level(230), { level: 3, into: 30 });
});

test("fallback grades earn no XP or weak spots", () => {
  const r = recordAnswer(emptyProgress(), "a", result({ source: "fallback", errorTags: ["meaning"] }), day(28));
  assert.equal(r.xpGained, 0);
  assert.deepEqual(r.progress.weakSpots, {});
});

test("prompt picker prefers unseen prompts and never repeats the current one", () => {
  const list = PROMPTS.ja.slice(0, 3);
  assert.equal(pickPrompt(list, [list[0].id, list[2].id], list[0].id).id, list[1].id);
  const seen = list.map((p) => p.id);
  assert.notEqual(pickPrompt(list, seen, list[0].id, () => 0).id, list[0].id);
});

test("prompt IDs are unique", () => {
  const ids = Object.values(PROMPTS).flat().map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("demo grading ignores punctuation, and server addresses are tidied", () => {
  const req = { lang: "ja", situation: "x", referenceAnswer: "駅はどこですか。", answer: "駅はどこですか" };
  assert.equal(demoGrade(req).verdict, "correct");
  assert.equal(demoGrade({ ...req, answer: "駅どこ" }).verdict, "almost");
  assert.equal(normalizeBaseUrl(" https://x.vercel.app/api/grade/ "), "https://x.vercel.app");
});

test("speech is added to the answer and capped at the limit", () => {
  assert.equal(appendTranscript("すみません、", " 駅はどこですか ", 300, false), "すみません、駅はどこですか");
  assert.equal(appendTranscript("abc", "defg", 5, false), "abcde");
  assert.equal(appendTranscript("Excusez-moi,", " où est la gare ?", 300, true), "Excusez-moi, où est la gare ?");
  assert.equal(appendTranscript("", "이거 얼마예요", 300, true), "이거 얼마예요");
  assert.match(errorMessage("not-allowed"), /blocked/);
  assert.match(errorMessage("something-new"), /type your answer/);
});

test("every language has prompts and appears in both language menus", () => {
  const html = readFileSync(join(__dirname, "../public/newtab.html"), "utf8");
  assert.deepEqual(Object.keys(PROMPTS).sort(), Object.keys(LANGUAGES).sort());
  for (const [code, prompts] of Object.entries(PROMPTS)) {
    assert.equal(prompts.length, 10, code);
    assert.ok(prompts.every((p) => p.id.startsWith(`${code}-`) && p.situation && p.referenceAnswer), code);
    assert.ok(html.includes(`value="${code}"`) && html.includes(`data-start="${code}"`), code);
  }
});
