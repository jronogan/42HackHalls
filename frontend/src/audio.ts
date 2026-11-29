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

/**
 * Firefox and browsers built on it (Zen, LibreWolf, ...) use the system's robotic voices
 * (eSpeak on Linux) that can't read Japanese or Chinese properly, so read-aloud is off there.
 * Sound effects are unaffected.
 */
const isFirefox = /firefox/i.test(navigator.userAgent);

export const canSpeak = () => "speechSynthesis" in window && !isFirefox;

// Some browsers only start loading the voice list once it has been asked for.
if (canSpeak()) window.speechSynthesis.getVoices();

const normalizeLang = (lang: string) => lang.toLowerCase().replace("_", "-");

/** Higher is better; -1 means "never use this voice for this language". */
function scoreVoice(voice: SpeechSynthesisVoice, lang: string): number {
  const have = normalizeLang(voice.lang);
  const want = normalizeLang(lang);
  if (!have.startsWith(want.slice(0, 2))) return -1;

  let score = 0;
  if (want.startsWith("zh")) {
    if (/hk|yue/.test(have)) return -1; // Cantonese: wrong pronunciation for Mandarin
    if (/tw/.test(have)) score -= 2; // Taiwan Mandarin: understandable but not the target
  }
  if (have === want) score += 10;
  if (/neural|natural|enhanced|premium|online/i.test(voice.name)) score += 5;
  if (/google/i.test(voice.name)) score += 3;
  if (/compact/i.test(voice.name)) score -= 3; // low-quality macOS variants
  if (/espeak/i.test(voice.name)) score -= 5; // very robotic
  return score;
}

function pickVoice(voices: SpeechSynthesisVoice[], lang: string): SpeechSynthesisVoice | undefined {
  let best: SpeechSynthesisVoice | undefined;
  let bestScore = -1;
  for (const voice of voices) {
    const score = scoreVoice(voice, lang);
    if (score > bestScore) {
      best = voice;
      bestScore = score;
    }
  }
  return best;
}

/** Reads target-language text aloud. Returns false if nothing was played. */
export function speak(text: string, lang: string): boolean {
  if (muted || !canSpeak() || !text) return false;
  const synth = window.speechSynthesis;
  const voices = synth.getVoices();

  // The voice list loads lazily. Wait for it rather than speaking with a default (often English) voice.
  if (!voices.length) {
    synth.addEventListener("voiceschanged", () => void speak(text, lang), { once: true });
    return true;
  }

  const voice = pickVoice(voices, lang);
  if (!voice) return false; // no suitable voice installed

  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = voice.lang;
  utterance.voice = voice;
  utterance.rate = 0.85;
  synth.speak(utterance);
  return true;
}
