# HackTheHalls

## Description

**Say It Lah** is a Chrome extension that teaches you to speak like a normal human, not a robot.

Duolingo and other apps mostly have you rebuild set sentences from word banks and multiple choice. Say It Lah puts you in an everyday situation, asks what you would say in your own words (typed or spoken), and has an AI tutor check meaning, grammar, politeness and naturalness. See the [extension](frontend/README.md) and [backend](backend/README.md) guides.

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
│   │   └── api-types.ts     zod request/response schemas shared with the extension
│   ├── scripts/
│   │   └── local-server.ts  local dev server
│   └── tests/               smoke tests and grading test set
├── frontend/                Chrome extension (new-tab page)
│   ├── public/              manifest, newtab.html, styles.css
│   ├── scripts/build.ts     esbuild bundler, outputs dist/
│   ├── src/                 new-tab UI, storage, progress, voice, audio
│   └── tests/
└── Readme.md
```
