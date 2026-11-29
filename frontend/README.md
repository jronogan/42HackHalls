# Speak Human: Chrome extension

**Speak like a normal human, not a robot.**

## The premise

Duolingo and other apps mostly have you rebuild set sentences from word banks and multiple choice. That teaches you to recognise a textbook line, and you can end up sounding like a robot when a real person is in front of you.

Speak Human puts you in an everyday situation and asks what *you* would say, typed or spoken, in your own words. With the live tutor connected, any correct and natural phrasing counts, and the feedback covers politeness and tone as well as grammar, so you learn how people actually talk.

## How it works

Replaces the new-tab page with a real situation in English. You answer in Japanese, Mandarin, Korean, Thai or French with no word bank, and the [backend](../backend/README.md) grades it.

## Features

- **Instant feedback:** verdict, example answer, romanization, tutor notes and a full explanation (blurred unless Pro).
- **Engaging:** daily streak, XP and levels, a 3-a-day goal ring, sound effects and confetti.
- **Weak spots:** counts the tutor's error tags so patterns show up.
- **Dark mode:** follows your system, or pick light or dark.
- **Voice answers:** press 🎤 Speak (or `Alt+R`), talk, press Stop, check the text, then submit. See [Voice input](#voice-input).
- **Mute:** one button (or `Alt+M`) silences sound effects and read-aloud. The choice is remembered.
- **Friendly input:** Enter checks, Shift+Enter adds a line, and Enter while composing Japanese, Chinese or Korean characters only confirms the characters. Hint, skip and retry are one click.
- **Accessible:** keyboard usable, screen-reader labels, and animations off if you prefer reduced motion.

## Quick start

Needs Node 20+ and Google Chrome.

```bash
cd frontend
npm install
npm run build
```

Then load it:

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `frontend/dist` folder.
4. Open a new tab. If Chrome asks whether to keep the new page, choose to keep it.

After a rebuild, click the reload icon on the extension's card, then open a new tab.

## Connecting the tutor

A build with no server address runs in **demo mode**: it only checks whether your answer matches the example. Don't use it to judge grading quality.

To connect, set the address when you build, then reload the extension:

```bash
API_BASE_URL=https://your-project.vercel.app npm run build
```

Use `http://localhost:3000` while running `npx vercel dev` in `backend/`. There is no in-app setting for the address.

If the backend restricts `ALLOWED_ORIGIN`, it must be `chrome-extension://<id>`, using the ID shown on `chrome://extensions`.

## Free and Pro

⚙️ has a **Set subscription to Pro** button. Pro removes the blur from the full explanation and shows a PRO badge; **Switch to Free** reverses it. It's a prototype switch saved on this computer, with no payment or account.

## Voice input

Speech is turned into text with Chrome's built-in speech recognition, then graded like a typed answer.

- The first time, Chrome asks for microphone access. If you blocked it, change it in Chrome's site settings for the extension.
- It needs an internet connection, even in demo mode. **Chrome sends the audio to Google's speech service.** The extension doesn't store it or send it to our backend.
- Pronunciation and tones aren't scored. The recogniser guesses the most likely words, so it can hide small mistakes or mishear a correct answer.
- An answer that is entirely spoken is sent as `inputMode: "voice"`. Once you edit it by hand it is sent as `"text"`.
- Recording stops after 60 seconds or when you switch tabs.
- Mute only affects sounds the extension plays; it doesn't turn off the microphone.
- The button is hidden in browsers without speech recognition. Some Chromium-based browsers show it but can't transcribe.

## Commands

| Command | What it does |
| --- | --- |
| `npm run build` | Bundle into `dist/` |
| `npm run watch` | Rebuild when TypeScript changes (also re-copies `public/`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Offline tests for streaks, XP, prompt picking, demo grading and voice helpers |

## Layout

| Path | Purpose |
| --- | --- |
| `public/` | `manifest.json`, `newtab.html`, `styles.css` (theme colours are at the top) |
| `src/newtab.ts` | Page controller: rendering and events |
| `src/api.ts` | `POST /api/grade`, timeouts, error messages, demo mode |
| `src/progress.ts` | Streak, XP, daily goal, weak spots |
| `src/storage.ts` | Settings and progress in `chrome.storage.local` |
| `src/audio.ts` | Sound effects and read-aloud, both behind the mute switch |
| `src/voice.ts` | Speech-to-text and microphone errors |
| `src/theme.ts`, `src/theme-init.ts` | Dark mode, applied before first paint |
| `src/prompts.json` | Bundled prompt bank |
| `scripts/build.ts` | esbuild bundling |
| `tests/` | Offline tests |

API types are imported directly from `../backend/shared/api-types.ts`, so there's no copy to keep in sync. Build from inside the full repository.

## Adding prompts

Add entries to `src/prompts.json`. Each needs a unique `id`, an emoji `icon`, an English `situation` and a `referenceAnswer`. Have a fluent speaker check the answers, including the existing starter ones. The Thai answers use the female polite particles (ค่ะ/คะ).

To add a language, extend `Lang` and `LANGUAGES` in `src/prompts.ts`, add 10 prompts, and add the option and welcome button in `public/newtab.html`.

## Not built yet

- Pronunciation scoring.
- Accounts, payment and enforcing the free tier. The 3-a-day figure is a goal, not a limit, and Pro is a local switch whose explanation is only visually blurred on Free.
- Extension icons for the Chrome toolbar and store listing.

## Troubleshooting

- **"Couldn't reach the tutor":** open `<address>/api/health` in the browser, and rebuild if the address is wrong.
- **"Tutor unavailable" on results:** the server is up but Claude isn't answering. See the backend's troubleshooting section.
- **No read-aloud:** your computer has no voice installed for that language.
- **No sound:** check the 🔊 button isn't muted.
