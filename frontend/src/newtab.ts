/** The new-tab page: show a situation, take an answer, show the grade. */
import type { ErrorTag, GradeResult, Level, Verdict } from "../../backend/shared/schema";
import { grade, normalizeBaseUrl, TutorError } from "./api";
import { canSpeak, playGoal, playVerdict, setMuted, speak } from "./audio";
import { confetti } from "./confetti";
import { byId, el } from "./dom";
import { answeredToday, currentStreak, DAILY_GOAL, level, recordAnswer, topWeakSpots, XP_PER_LEVEL } from "./progress";
import { LANGUAGES, pickPrompt, PROMPTS, type Lang, type Prompt } from "./prompts";
import { loadState, onExternalChange, updateState, type State, type Theme } from "./storage";
import { applyTheme } from "./theme";
import { appendTranscript, canListen, listen, type Listening } from "./voice";

const VERDICTS: Record<Verdict, { icon: string; title: string }> = {
  correct: { icon: "🎉", title: "Nailed it!" },
  almost: { icon: "💪", title: "Almost there" },
  incorrect: { icon: "🌱", title: "Not quite yet" },
};

const TAG_LABELS: Record<ErrorTag, string> = {
  formality: "Politeness level",
  verb_tense: "Verb tense",
  verb_form: "Verb form",
  particle: "Particles",
  measure_word: "Measure words",
  word_order: "Word order",
  gender_agreement: "Gender agreement",
  number_agreement: "Number agreement",
  article: "Articles",
  preposition: "Prepositions",
  vocab_choice: "Word choice",
  missing_word: "Missing words",
  spelling: "Spelling",
  meaning: "Meaning",
  wrong_language: "Wrong language",
};

/** Set when the extension is built (API_BASE_URL). Empty means demo mode. */
const API_BASE_URL = normalizeBaseUrl(__API_BASE_URL__);

const VOICE_IDLE = "Or press Speak (Alt+R). Chrome uses Google to turn your speech into text.";

const LOADING_LINES = ["Your tutor is reading…", "Checking the meaning…", "Checking politeness…", "Almost done…"];

const answerBox = byId<HTMLTextAreaElement>("answer");
const form = byId<HTMLFormElement>("answer-form");
const submitButton = byId<HTMLButtonElement>("submit");
const settingsDialog = byId<HTMLDialogElement>("settings");
const welcomeDialog = byId<HTMLDialogElement>("welcome");

let state: State;
let prompt: Prompt;
/** XP and streak are only counted once each time a prompt is shown. */
let counted = false;
/** Bumped whenever the screen moves on, so late replies are ignored. */
let attempt = 0;
let loading = false;
let loadingTimer: number | undefined;
/** Set while the microphone is in use. */
let listening: Listening | undefined;
/** True while the whole answer came from speech, so the grader ignores spelling and punctuation. */
let spoken = false;

// ---------- Rendering ----------

function renderHeader(): void {
  const { progress, settings } = state;
  const now = new Date();
  const done = answeredToday(progress, now);
  const { level: current, into } = level(progress.xp);

  byId("streak").textContent = String(currentStreak(progress, now));
  byId("level").textContent = `Level ${current}`;
  byId("xp-text").textContent = `${into} / ${XP_PER_LEVEL} XP`;
  byId("xp-fill").style.width = `${(into / XP_PER_LEVEL) * 100}%`;

  const goal = byId("goal");
  goal.style.setProperty("--done", String(Math.min(done / DAILY_GOAL, 1)));
  byId("goal-text").textContent = done >= DAILY_GOAL ? "✓" : `${done}/${DAILY_GOAL}`;
  goal.title = done >= DAILY_GOAL ? `Daily goal complete (${done} today)` : `${done} of ${DAILY_GOAL} answers today`;
  goal.setAttribute("aria-label", goal.title);

  const mute = byId<HTMLButtonElement>("mute");
  mute.textContent = settings.muted ? "🔇" : "🔊";
  mute.title = `${settings.muted ? "Unmute" : "Mute"} (Alt+M)`;
  mute.setAttribute("aria-label", "Mute sounds");
  mute.setAttribute("aria-pressed", String(settings.muted));

  const dark = document.documentElement.dataset.theme === "dark";
  const themeButton = byId<HTMLButtonElement>("theme-toggle");
  themeButton.textContent = dark ? "☀️" : "🌙";
  themeButton.title = dark ? "Switch to light mode" : "Switch to dark mode";
  themeButton.setAttribute("aria-label", themeButton.title);

  byId<HTMLSelectElement>("lang").value = settings.lang;
  byId("demo-banner").hidden = API_BASE_URL !== "";
  renderPlan();
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-speak]")) {
    button.disabled = settings.muted;
    button.title = settings.muted ? "Unmute to listen" : "Listen";
  }
}

/** Shows or blurs everything that depends on the subscription. */
function renderPlan(): void {
  const pro = state.settings.plan === "pro";
  byId("pro-tag").hidden = !pro;
  byId("plan-name").textContent = pro ? "Pro" : "Free";
  byId("plan-toggle").textContent = pro ? "Switch to Free" : "Set subscription to Pro";
  for (const section of document.querySelectorAll(".pro")) {
    section.classList.toggle("unlocked", pro);
    section.querySelector(".pro-text")?.setAttribute("aria-hidden", String(!pro));
    const badge = section.querySelector<HTMLElement>(".pro-badge");
    if (badge) badge.hidden = pro;
  }
}

function renderWeakSpots(): void {
  const spots = topWeakSpots(state.progress);
  const max = spots[0]?.[1] ?? 1;
  byId("weak-empty").hidden = spots.length > 0;
  byId("weak-list").replaceChildren(
    ...spots.map(([tag, count]) => {
      const bar = el("span", "bar");
      bar.style.width = `${(count / max) * 100}%`;
      return el(
        "li",
        "",
        el("span", "weak-name", TAG_LABELS[tag] ?? tag),
        el("span", "weak-count", `${count}×`),
        el("span", "track", bar),
      );
    }),
  );
}

function render(): void {
  renderHeader();
  renderWeakSpots();
}

function showPrompt(next: Prompt): void {
  attempt++;
  prompt = next;
  counted = false;
  setLoading(false);
  cancelListening();
  spoken = false;
  const language = LANGUAGES[state.settings.lang];
  byId("prompt-icon").textContent = prompt.icon;
  byId("prompt-label").textContent = `${language.flag} Say it in ${language.name}`;
  byId("situation").textContent = prompt.situation;
  answerBox.value = "";
  answerBox.lang = language.speech;
  answerBox.placeholder = language.placeholder;
  byId("hint").hidden = true;
  showForm();
}

function showForm(): void {
  byId("result").hidden = true;
  byId("error").hidden = true;
  form.hidden = false;
  updateInput();
  answerBox.focus();
}

function newPrompt(): void {
  showPrompt(pickPrompt(PROMPTS[state.settings.lang], state.progress.seen, prompt?.id));
}

function updateInput(): void {
  byId("count").textContent = `${answerBox.value.length} / ${answerBox.maxLength}`;
  submitButton.disabled = loading || !!listening || answerBox.value.trim() === "";
  answerBox.readOnly = loading || !!listening;
  byId<HTMLButtonElement>("mic").disabled = loading;
  byId("clear").hidden = loading || !!listening || answerBox.value === "";
}

// ---------- Voice input ----------

function showMic(active: boolean, status: string): void {
  const mic = byId("mic");
  mic.textContent = active ? "⏹ Stop" : "🎤 Speak";
  mic.setAttribute("aria-pressed", String(active));
  byId("voice-status").textContent = status;
}

/** Throws away the current recording session, e.g. when moving to another prompt. */
function cancelListening(): void {
  listening?.abort();
  listening = undefined;
  showMic(false, VOICE_IDLE);
  updateInput();
}

function toggleListening(): void {
  if (loading || form.hidden) return;
  if (listening) {
    byId("voice-status").textContent = "Finishing…";
    listening.stop();
    return;
  }
  window.speechSynthesis?.cancel(); // don't record the read-aloud voice
  byId("error").hidden = true;
  const before = answerBox.value;
  const wasSpoken = spoken || before.trim() === "";
  showMic(true, "Waiting for the microphone…");
  const language = LANGUAGES[state.settings.lang];
  listening = listen(language.speech, {
    onStart() {
      byId("voice-status").textContent = "Listening… speak now, then press Stop.";
    },
    onText(text) {
      answerBox.value = appendTranscript(before, text, answerBox.maxLength, language.spaced);
      spoken = wasSpoken;
      updateInput();
    },
    onEnd(error) {
      listening = undefined;
      showMic(false, answerBox.value === before ? VOICE_IDLE : "Check the text, then press Check my answer.");
      updateInput();
      if (error) {
        byId("error").textContent = error;
        byId("error").hidden = false;
      }
      if (!submitButton.disabled) submitButton.focus();
    },
  });
  updateInput();
}

function setLoading(value: boolean): void {
  loading = value;
  window.clearInterval(loadingTimer);
  byId("loading").hidden = !value;
  submitButton.textContent = value ? "Checking…" : "Check my answer";
  if (value) {
    let line = 0;
    const show = () => (byId("loading-text").textContent = LOADING_LINES[Math.min(line++, LOADING_LINES.length - 1)]);
    show();
    loadingTimer = window.setInterval(show, 1200);
  }
  updateInput();
}

function speakButton(text: string): HTMLButtonElement {
  const button = el("button", "icon-button", "🔈");
  button.type = "button";
  button.dataset.speak = "";
  button.setAttribute("aria-label", "Listen");
  button.addEventListener("click", () => {
    if (!speak(text, LANGUAGES[state.settings.lang].speech)) {
      button.after(el("small", "muted-text", "No voice for this language is installed."));
      button.remove();
    }
  });
  return button;
}

function showResult(result: GradeResult, xpGained: number, goalReached: boolean): void {
  const verdict = VERDICTS[result.verdict];
  const speech = LANGUAGES[state.settings.lang].speech;
  const card = byId("result");
  card.className = `card result ${result.verdict}`;

  const heading = el(
    "div",
    "verdict",
    el("span", "verdict-icon", verdict.icon),
    el("div", "", el("h2", "", verdict.title), el("p", "", result.encouragement)),
  );
  if (xpGained) heading.append(el("span", "xp-pop", `+${xpGained} XP`));

  const parts: Node[] = [heading];

  if (result.source === "fallback") {
    parts.push(el("p", "banner", "⚠️ Tutor unavailable. This answer wasn't checked and doesn't count. Try again in a moment."));
  } else if (result.source === "mock") {
    const demo = API_BASE_URL === "";
    parts.push(
      el(
        "p",
        "banner",
        demo
          ? "Demo mode: your answer was only compared with the example, so other correct phrasings show as “almost”."
          : "The server is in mock mode: this is a fixed test response.",
      ),
    );
  }
  if (goalReached) parts.push(el("p", "banner success", "🏆 Daily goal complete! Come back tomorrow to keep your streak."));

  const yours = el("p", "target", answerBox.value.trim());
  yours.lang = speech;
  parts.push(el("section", "", el("h3", "", "You said"), yours));

  if (result.modelAnswer) {
    const model = el("p", "target", result.modelAnswer);
    model.lang = speech;
    const row = el("div", "model-row", model);
    if (canSpeak()) row.append(speakButton(result.modelAnswer));
    const section = el("section", "", el("h3", "", result.source === "claude" ? "A natural way to say it" : "Example answer"), row);
    if (result.romanization) section.append(el("p", "romanization", result.romanization));
    parts.push(section);
  }

  if (result.notes.length) {
    parts.push(
      el(
        "section",
        "",
        el("h3", "", "Tutor notes"),
        ...result.notes.map((note) =>
          el(
            "div",
            "note",
            el("span", "chip", note.type),
            el("p", "", note.issue),
            el("p", "fix", `→ ${note.fix}`),
            el("p", "muted-text", note.why),
          ),
        ),
      ),
    );
  }

  if (result.detailed) {
    // Blurred, and hidden from screen readers, until renderPlan() unlocks it for Pro.
    const text = el("p", "pro-text", result.detailed);
    parts.push(
      el("section", "pro", el("h3", "", "Full explanation"), text, el("span", "pro-badge", "🔒 Included with Pro")),
    );
  }

  const retry = el("button", "button secondary", "Try again");
  retry.type = "button";
  retry.addEventListener("click", showForm);
  const next = el("button", "button primary", "Next situation →");
  next.type = "button";
  next.addEventListener("click", newPrompt);
  parts.push(el("div", "actions", retry, next));

  card.replaceChildren(...parts);
  card.hidden = false;
  form.hidden = true;
  renderHeader();
  next.focus({ preventScroll: true });
  card.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

// ---------- Actions ----------

async function submit(): Promise<void> {
  const answer = answerBox.value.trim();
  if (!answer || loading || listening) return;
  const mine = ++attempt;
  const answered = prompt;
  const { settings, installId } = state;
  byId("error").hidden = true;
  setLoading(true);

  try {
    const result = await grade(API_BASE_URL, {
      installId,
      lang: settings.lang,
      level: settings.level,
      promptId: answered.id,
      situation: answered.situation,
      referenceAnswer: answered.referenceAnswer,
      answer,
      inputMode: spoken ? "voice" : "text",
    });
    if (mine !== attempt) return;

    let xpGained = 0;
    let goalReached = false;
    // An unchecked (fallback) answer doesn't count toward XP, streak or the daily goal, so a retry can.
    if (!counted && result.source !== "fallback") {
      state = await updateState((s) => {
        const recorded = recordAnswer(s.progress, answered.id, result, new Date());
        s.progress = recorded.progress;
        ({ xpGained, goalReached } = recorded);
      });
      counted = true;
      if (mine !== attempt) return;
    }

    setLoading(false);
    showResult(result, xpGained, goalReached);
    renderWeakSpots();
    if (goalReached) playGoal();
    else if (result.source !== "fallback") playVerdict(result.verdict);
    if (goalReached || (result.verdict === "correct" && result.source !== "fallback")) confetti();
  } catch (err) {
    if (mine !== attempt) return;
    console.error(err);
    setLoading(false);
    const message = err instanceof TutorError ? err.message : "Something went wrong. Please try again.";
    byId("error").textContent = `${message} Your answer is still here.`;
    byId("error").hidden = false;
    answerBox.focus();
  }
}

async function saveSettings(change: (s: State) => void): Promise<void> {
  state = await updateState(change);
  setMuted(state.settings.muted);
  applyTheme(state.settings.theme);
  render();
}

const toggleMute = () => saveSettings((s) => (s.settings.muted = !s.settings.muted));

async function changeLanguage(lang: Lang): Promise<void> {
  await saveSettings((s) => (s.settings.lang = lang));
  newPrompt();
}

function openSettings(): void {
  listening?.stop();
  const { settings } = state;
  byId<HTMLSelectElement>("level-select").value = settings.level;
  byId<HTMLSelectElement>("theme-select").value = settings.theme;
  settingsDialog.showModal();
}

function wireEvents(): void {
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    void submit();
  });
  answerBox.addEventListener("input", () => {
    spoken = false; // edited by hand, so judge it as writing
    updateInput();
  });
  byId("voice").hidden = !canListen();
  byId("mic").addEventListener("click", toggleListening);
  byId("clear").addEventListener("click", () => {
    answerBox.value = "";
    spoken = false;
    showMic(false, VOICE_IDLE);
    updateInput();
    answerBox.focus();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) listening?.stop(); // never keep recording in a background tab
  });
  answerBox.addEventListener("keydown", (e) => {
    // While typing Japanese or Chinese, Enter confirms the characters, so it must not submit.
    if (e.key !== "Enter" || e.shiftKey || e.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    void submit();
  });

  byId("skip").addEventListener("click", newPrompt);
  byId("hint-button").addEventListener("click", () => {
    const hint = byId("hint");
    // Split into whole characters, so Thai vowel and tone marks stay with their letter.
    const characters = Array.from(new Intl.Segmenter().segment(prompt.referenceAnswer), (part) => part.segment);
    hint.textContent = `Starts with: ${characters.slice(0, Math.ceil(characters.length / 3)).join("")}…`;
    hint.lang = LANGUAGES[state.settings.lang].speech;
    hint.hidden = false;
    answerBox.focus();
  });

  byId("mute").addEventListener("click", () => void toggleMute());
  document.addEventListener("keydown", (e) => {
    if (e.altKey && e.code === "KeyR" && canListen() && !document.querySelector("dialog[open]")) {
      e.preventDefault();
      toggleListening();
    }
    if (e.altKey && e.code === "KeyM") {
      e.preventDefault();
      void toggleMute();
    }
  });
  byId("theme-toggle").addEventListener("click", () => {
    const next: Theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    void saveSettings((s) => (s.settings.theme = next));
  });
  byId<HTMLSelectElement>("lang").addEventListener("change", (e) => {
    void changeLanguage((e.target as HTMLSelectElement).value as Lang);
  });

  byId("open-settings").addEventListener("click", openSettings);
  byId("plan-toggle").addEventListener("click", () => {
    void saveSettings((s) => (s.settings.plan = s.settings.plan === "pro" ? "free" : "pro"));
  });
  byId("settings-cancel").addEventListener("click", () => settingsDialog.close());
  byId<HTMLFormElement>("settings-form").addEventListener("submit", (e) => {
    e.preventDefault();
    void saveSettings((s) => {
      s.settings.level = byId<HTMLSelectElement>("level-select").value as Level;
      s.settings.theme = byId<HTMLSelectElement>("theme-select").value as Theme;
    }).then(() => settingsDialog.close());
  });

  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-start]")) {
    button.addEventListener("click", () => welcomeDialog.close(button.dataset.start));
  }
  welcomeDialog.addEventListener("close", () => {
    const chosen = (welcomeDialog.returnValue || state.settings.lang) as Lang;
    void saveSettings((s) => (s.settings.onboarded = true)).then(() => changeLanguage(chosen));
  });

  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    applyTheme(state.settings.theme);
    renderHeader();
  });

  onExternalChange(async () => {
    const previous = state.settings.lang;
    state = await loadState();
    setMuted(state.settings.muted);
    applyTheme(state.settings.theme);
    render();
    if (state.settings.lang !== previous) newPrompt();
  });
}

async function start(): Promise<void> {
  state = await loadState();
  setMuted(state.settings.muted);
  applyTheme(state.settings.theme);
  if (canSpeak()) window.speechSynthesis.getVoices(); // starts loading the voice list
  wireEvents();
  render();
  newPrompt();
  if (!state.settings.onboarded) welcomeDialog.showModal();
}

void start();
