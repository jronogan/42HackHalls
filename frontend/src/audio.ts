/** All sound goes through here, so one mute switch silences everything. */
import type { Verdict } from "../../backend/shared/api-types";

let muted = false;
let context: AudioContext | undefined;

export function setMuted(value: boolean): void {
  muted = value;
  if (muted) {
    window.speechSynthesis?.cancel();
    void context?.close();
    context = undefined;
  }
}

/** Short synthesised notes, so no audio files need bundling. */
function playNotes(frequencies: number[], type: OscillatorType = "sine"): void {
  if (muted) return;
  context ??= new AudioContext();
  const ctx = context;
  void ctx.resume();
  frequencies.forEach((frequency, i) => {
    const start = ctx.currentTime + i * 0.09;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.3);
  });
}

export function playVerdict(verdict: Verdict): void {
  if (verdict === "correct") playNotes([523.25, 659.25, 783.99, 1046.5]);
  else if (verdict === "almost") playNotes([440, 554.37]);
  else playNotes([277.18, 220], "triangle");
}

export function playGoal(): void {
  playNotes([523.25, 523.25, 783.99, 1046.5, 1318.51]);
}

export const canSpeak = () => "speechSynthesis" in window;

/** Reads target-language text aloud. Returns false if nothing was played. */
export function speak(text: string, lang: string): boolean {
  if (muted || !canSpeak() || !text) return false;
  const synth = window.speechSynthesis;
  const voices = synth.getVoices();
  const prefix = lang.slice(0, 2);
  const voice = voices.find((v) => v.lang === lang) ?? voices.find((v) => v.lang.startsWith(prefix));
  // The voice list loads lazily; only give up once we know it has no match.
  if (voices.length && !voice) return false;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  if (voice) utterance.voice = voice;
  utterance.rate = 0.85;
  synth.speak(utterance);
  return true;
}
