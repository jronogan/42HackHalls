/** Streak, XP, daily goal and weak spots. Pure functions: no DOM, no storage. */
import type { ErrorTag, GradeResult, Verdict } from "../../backend/shared/api-types";

export const DAILY_GOAL = 3;
export const XP_PER_LEVEL = 100;
const XP_FOR: Record<Verdict, number> = { correct: 20, almost: 10, incorrect: 3 };
const SEEN_LIMIT = 40;

export interface Progress {
  xp: number;
  streak: number;
  /** Local date (YYYY-MM-DD) of the last graded answer, "" if none. */
  lastDay: string;
  /** Answers given on `lastDay`. */
  todayCount: number;
  weakSpots: Partial<Record<ErrorTag, number>>;
  /** Prompt IDs answered recently, oldest first. */
  seen: string[];
}

export const emptyProgress = (): Progress => ({
  xp: 0,
  streak: 0,
  lastDay: "",
  todayCount: 0,
  weakSpots: {},
  seen: [],
});

/** The learner's local calendar date, not UTC, so streaks roll over at their midnight. */
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function previousDay(date: Date): string {
  const d = new Date(date);
  d.setDate(d.getDate() - 1);
  return dayKey(d);
}

/** What to show today: yesterday's streak is still alive, anything older is gone. */
export function currentStreak(p: Progress, now: Date): number {
  return p.lastDay === dayKey(now) || p.lastDay === previousDay(now) ? p.streak : 0;
}

export function answeredToday(p: Progress, now: Date): number {
  return p.lastDay === dayKey(now) ? p.todayCount : 0;
}

export interface Recorded {
  progress: Progress;
  xpGained: number;
  /** True only on the answer that completes today's goal. */
  goalReached: boolean;
}

export function recordAnswer(p: Progress, promptId: string, result: GradeResult, now: Date): Recorded {
  const today = dayKey(now);
  const todayCount = answeredToday(p, now) + 1;
  const streak = p.lastDay === today ? p.streak : currentStreak(p, now) + 1;

  // A fallback grade wasn't really checked, so it keeps the streak but earns nothing.
  const graded = result.source !== "fallback";
  const xpGained = graded ? XP_FOR[result.verdict] : 0;
  const weakSpots = { ...p.weakSpots };
  if (graded) {
    for (const tag of result.errorTags) weakSpots[tag] = (weakSpots[tag] ?? 0) + 1;
  }

  const seen = [...p.seen.filter((id) => id !== promptId), promptId].slice(-SEEN_LIMIT);

  return {
    progress: { xp: p.xp + xpGained, streak, lastDay: today, todayCount, weakSpots, seen },
    xpGained,
    goalReached: todayCount === DAILY_GOAL,
  };
}

export function level(xp: number): { level: number; into: number } {
  return { level: Math.floor(xp / XP_PER_LEVEL) + 1, into: xp % XP_PER_LEVEL };
}

export function topWeakSpots(p: Progress, count = 4): [ErrorTag, number][] {
  return (Object.entries(p.weakSpots) as [ErrorTag, number][]).sort((a, b) => b[1] - a[1]).slice(0, count);
}
