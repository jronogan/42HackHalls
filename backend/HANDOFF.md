# Handoff: backend setup and deploy session (Sat 28 Nov 2026)

Notes for picking this work up on another device. Covers what was done, what's live, what's blocked, and the next steps in order. Read alongside `CLAUDE.md` (project context) and `README.md` (commands).

## Where things stand

| Area | State |
| --- | --- |
| Backend on Vercel | **Live at https://say-it-grader.vercel.app**, in `GRADER_MODE=mock` |
| Extension (`frontend/`) | Builds and works against the Vercel URL; shows the fixed mock feedback |
| Real Claude grading | **Blocked:** the Anthropic account has no API credit ("Your credit balance is too low") |
| Grading pass rate | Unknown. The one run used the fallback for every case, so its 55% is meaningless |
| Git | Work is committed on branch `adjustment`. **The push failed** (stale GitHub login on the first device); check `git log origin/adjustment` to see whether it landed |

Rough overall progress toward the demo: about 55–60%. Code is mostly done; real grading, prompt tuning, and pitch prep are not.

## Quick checks

- `https://say-it-grader.vercel.app/api/health` → `{"ok":true,"mode":"mock",...}` means the backend is up.
- The root URL `https://say-it-grader.vercel.app/` returns 404. That's expected: there are only two routes.
- `/api/grade` in a browser says "Use POST". Also expected.
- Per-deployment URLs (`say-it-grader-<hash>-mcnaths-projects.vercel.app`) are behind Vercel login. Always use the `say-it-grader.vercel.app` alias.

## Set up on a new device (Windows)

PowerShell blocks `npm.ps1` by default. Either run this once:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

or type `npm.cmd` / `npx.cmd` everywhere instead of `npm` / `npx`.

```powershell
git clone https://github.com/jronogan/42HackHalls.git
cd 42HackHalls
git checkout adjustment

cd backend
npm install
copy .env.example .env        # then edit .env: paste the API key, set GRADER_MODE
npm run test:smoke            # offline, should print "All smoke checks passed"

npx vercel login              # opens a browser
npx vercel link --yes --project say-it-grader   # reconnects to the existing project

cd ..\frontend
npm install
$env:API_BASE_URL="https://say-it-grader.vercel.app"; npm run build
```

Then load the extension: `chrome://extensions` → Developer mode → **Load unpacked** → `frontend\dist`. Open a new tab.

Things that don't travel through git and must be redone per device: `backend\.env` (API key), the `.vercel` link folder, `node_modules`, and `frontend\dist`.

The README's bash-style commands need PowerShell equivalents:
- `cp a b` → `copy a b`
- `BASE_URL=https://... npm run test:grading` → `$env:BASE_URL="https://..."; npm run test:grading`
- The multi-line `curl` example → run it in Git Bash, or use `curl.exe` on one line

## What changed this session (commit "Fix Vercel deploy and add local dev server for backend")

- **`tsconfig.json`: `ESNext`/`Bundler` → `NodeNext`.** Vercel compiled the functions to ES module syntax while `package.json` is CommonJS, so every request crashed with "Cannot use import statement outside a module" (HTTP 500).
- **`lib/env.ts` (new):** reads `GRADER_MODE`, `CLAUDE_MODEL`, `CLAUDE_EFFORT` and `ALLOWED_ORIGIN` with whitespace trimmed. Piping a value into `vercel env add` from PowerShell stored `mock\r`, which silently disabled mock mode.
- **`lib/grader.ts`: `max_tokens` 1500 → 4000.** Haiku 5.5 thinks by default and thinking counts toward `max_tokens`; 1500 risked cutting off the JSON reply and sending every grade to the fallback.
- **`scripts/local-server.ts` + `npm run dev:local` (new):** runs the `api/*.ts` handlers on `http://localhost:3000` with plain Node, no Vercel login needed. To use it with the extension, rebuild the frontend with `API_BASE_URL=http://localhost:3000`.
- **`.vercelignore` (new):** keeps `.env` (the API key), `tests` and `scripts` out of Vercel uploads.
- **`.gitignore` (created by `vercel link`):** ignores `.vercel` and `.env*`.

Verified: typecheck and `test:smoke` pass; on the deployment, `/api/health`, the CORS preflight from a `chrome-extension://` origin, and `/api/grade` (mock) all work; the extension shows mock feedback.

## Next steps, in order

1. **Push the branch** if it didn't land. On the first device the saved GitHub login was rejected ("Invalid username or token"). Fix: remove the `git:https://github.com` entry in Windows Credential Manager, then `git push origin adjustment` and sign in. If that gives a 403, ask the repo owner (jronogan) to add you as a collaborator.
2. **Buy API credit** at console.anthropic.com → Plans & Billing ($5 is plenty for Haiku). A Claude.ai subscription doesn't cover API use. Set a monthly spend limit while there. Make sure the key in `.env` belongs to the same organization.
3. **Run real grading locally:** set `GRADER_MODE=live` in `backend\.env`, then `npm run test:grading`. Check that no case says `fallback`, and fix anything the API rejects (the CLAUDE.md flags `output_config` / `effort` as untested).
4. **Switch Vercel to live:**
   - Add `ANTHROPIC_API_KEY` in the **Vercel dashboard** (Project → Settings → Environment Variables → Production). Don't pipe it in from PowerShell: a trailing `\r` would break authentication, and the key is not trimmed by `lib/env.ts`.
   - Change `GRADER_MODE` from `mock` to `live`. Edit it in the dashboard; the CLI refuses `vercel env rm` without explicit confirmation (`--confirm-name GRADER_MODE`).
   - Redeploy: `cd backend; npx vercel deploy --prod --yes`.
   - Check `/api/health` shows `"mode":"live","hasApiKey":true`. The extension doesn't need a rebuild.
5. **Grading quality:** confirm the two launch languages, grow `tests/cases.json` to 20+ cases per language, have a fluent speaker check expected verdicts, tune `lib/prompt.ts` (add worked examples rather than rules), and record the pass rate for the pitch.
6. **Latency:** target under 3 s median. Try `CLAUDE_EFFORT=low` if slower.
7. **Demo prep:** pick demo answers in advance and test them repeatedly, record a backup video, gather quotes from 5+ test users, set the spend limit, optionally lock `ALLOWED_ORIGIN` to the extension ID.

Deadlines: feature freeze Sun 29 Nov 23:59; submit by Mon 30 Nov 23:59 SGT (team aims for 21:00).

## Loose ends

- An empty `package-lock.json` in the repo root is staged on the first device but not committed. It's a stray file; don't commit it.
- `npm install` in `backend` reported 38 vulnerabilities (mostly from dev tools such as the Vercel CLI). Not reviewed. Don't run `npm audit fix --force` before the deadline.
- On the first device, a background server was once killed because the machine ran low on memory. Running `npm run dev:local` in your own terminal avoids that.
- Optional: make the root URL redirect to `/api/health` so teammates don't see a 404.

## Resuming with Claude Code

Open the repo and say something like:

> Read backend/HANDOFF.md and backend/CLAUDE.md, then continue from "Next steps". I've [bought API credit / pushed the branch / etc.].
