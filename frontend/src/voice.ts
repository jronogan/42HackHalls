/**
 * Speech-to-text using Chrome's built-in recognition, so the backend still only receives text.
 * Chrome sends the audio to Google's speech service; the extension never stores it.
 */

/** The parts of the Web Speech API used here (TypeScript's DOM types don't include it). */
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionConstructor = new () => Recognition;

/** Stops a forgotten microphone. */
const MAX_LISTEN_MS = 60_000;

const BLOCKED =
  "Microphone access is blocked. Allow it from the icon in the address bar or in Chrome's site settings, then try again.";

const ERRORS: Record<string, string> = {
  "not-allowed": BLOCKED,
  "service-not-allowed": "Chrome isn't allowing speech recognition here. You can still type your answer.",
  "audio-capture": "No microphone was found. Plug one in, or type your answer.",
  network: "Speech recognition needs an internet connection. Check it, or type your answer.",
  "no-speech": "I didn't hear anything. Try again, a little closer to the microphone.",
  "language-not-supported": "Speech recognition doesn't support this language here. You can still type your answer.",
};

const GENERIC = "Voice input stopped unexpectedly. Try again, or type your answer.";

function recognitionConstructor(): RecognitionConstructor | undefined {
  const w = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export const canListen = () => 
  !!recognitionConstructor() && !/firefox/i.test(navigator.userAgent);

export function errorMessage(code: string): string {
  return ERRORS[code] ?? GENERIC;
}

/** Adds speech to what's already in the box, with a space for languages that use one. */
export function appendTranscript(existing: string, spoken: string, maxLength: number, spaced: boolean): string {
  const words = spoken.trim();
  const gap = spaced && words && existing && !/\s$/.test(existing) ? " " : "";
  return (existing + gap + words).slice(0, maxLength);
}

export interface ListenHandlers {
  /** The microphone is open: tell the learner to speak. */
  onStart(): void;
  /** Everything heard so far in this session; later words may still change. */
  onText(text: string): void;
  /** Called once when listening finishes, with a message if something went wrong. */
  onEnd(error?: string): void;
}

export interface Listening {
  /** Finish and keep the words. */
  stop(): void;
  /** Cancel at once; no more handlers are called. */
  abort(): void;
}

export function listen(lang: string, handlers: ListenHandlers): Listening {
  let recognition: Recognition | undefined;
  let finished = false;
  let timer: number | undefined;

  const finish = (error?: string) => {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    handlers.onEnd(error);
  };

  async function begin(): Promise<void> {
    await Promise.resolve(); // so no handler runs before listen() has returned
    // Asking for the microphone first makes Chrome show its permission prompt on extension pages.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of stream.getTracks()) track.stop();
    } catch (err) {
      const denied = err instanceof DOMException && err.name === "NotAllowedError";
      finish(errorMessage(denied ? "not-allowed" : "audio-capture"));
      return;
    }
    if (finished) return; // cancelled while the permission prompt was open

    const Constructor = recognitionConstructor();
    if (!Constructor) return finish(errorMessage("service-not-allowed"));

    let error: string | undefined;
    let heard = false;
    recognition = new Constructor();
    recognition.lang = lang;
    recognition.continuous = true; // learners pause to think
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      if (finished) return;
      const text = Array.from(event.results, (result) => result[0].transcript).join("");
      heard ||= text.trim() !== "";
      handlers.onText(text);
    };
    recognition.onerror = (event) => {
      if (event.error !== "aborted") error = errorMessage(event.error);
    };
    recognition.onend = () => finish(error ?? (heard ? undefined : errorMessage("no-speech")));

    try {
      recognition.start();
    } catch {
      return finish(GENERIC);
    }
    timer = window.setTimeout(() => recognition?.stop(), MAX_LISTEN_MS);
    handlers.onStart();
  }

  void begin();

  return {
    stop() {
      // Before recognition starts there are no words to keep.
      if (recognition) recognition.stop();
      else finish();
    },
    abort() {
      finished = true;
      window.clearTimeout(timer);
      recognition?.abort();
    },
  };
}
