# HackTheHalls

## Description

**Say It Lah** is a Web extension that teaches you to speak like a normal human, not a robot.

Duolingo and other apps mostly have you rebuild set sentences from word banks and multiple choice. Say It Lah puts you in an everyday situation, asks what you would say in your own words (typed or spoken), and has an AI tutor check meaning, grammar, politeness and naturalness. See the [extension](frontend/README.md) and [backend](backend/README.md) guides.

## Getting started

You need Node 20+ and Google Chrome. Run the commands from the repository root.

### 1. Start the backend (mock mode, no API key needed)

```bash
cd backend
npm install
GRADER_MODE=mock npm run dev:local     # http://localhost:3000
```

Leave it running. Every answer gets a fixed test response in mock mode.

### 2. Build the extension

In a second terminal:

```bash
cd frontend
npm install
API_BASE_URL=http://localhost:3000 npm run build
```

Without `API_BASE_URL`, the extension runs in demo mode and only compares your answer with the example.

### 3. Load it in Chrome

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `frontend/dist` folder.
3. Open a new tab, pick a language, answer the situation and press Enter.

After a rebuild, click the reload icon on the extension's card.

### Real grading

- **Deployed backend:** build with `API_BASE_URL=https://say-it-grader.vercel.app npm run build`.
- **Local backend:** in `backend/`, run `cp .env.example .env`, add your `ANTHROPIC_API_KEY`, keep `GRADER_MODE=live`, then run `npm run dev:local`.

Live requests are billed to the API key. If results show "Tutor unavailable", the server isn't getting answers from Claude.

### Checks

| Folder | Commands |
| --- | --- |
| `backend/` | `npm run typecheck`, `npm run test:smoke` (offline), `npm run test:grading` (needs an API key) |
| `frontend/` | `npm run typecheck`, `npm test` |

## File Structure

```
42HackHalls/
├── backend/                 Vercel serverless API (grading with Claude)
│   ├── api/
│   │   ├── grade.ts         POST /api/grade
│   │   └── health.ts        GET /api/health
│   ├── lib/
│   │   ├── env.ts
│   │   ├── fallback.ts      fallback and mock grades
│   │   ├── grader.ts        Claude call, retry, fallback
│   │   ├── http.ts          CORS and body parsing
│   │   ├── languages.ts
│   │   ├── prompt.ts        system prompt and user message
│   │   ├── rateLimit.ts
│   │   └── schema.ts        JSON schema for Claude, normalizeGrade()
│   ├── shared/
│   │   └── schema.ts        zod request/response schemas shared with the extension
│   ├── scripts/
│   │   └── local-server.ts  local dev server
│   └── tests/               smoke tests and grading test set
├── frontend/                Chrome extension (new-tab page)
│   ├── public/              manifest, icons, newtab.html, styles.css
│   ├── scripts/build.ts     esbuild bundler, outputs dist/
│   ├── src/                 new-tab UI, storage, progress, voice, audio
│   └── tests/
└── Readme.md
```
