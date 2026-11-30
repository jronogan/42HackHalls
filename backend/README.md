# Translation tutor: grading backend

One serverless endpoint on Vercel. The extension sends the learner's answer, and the backend asks Claude to grade it and returns structured feedback.

```
POST /api/grade   ->  grade an answer (main endpoint)
GET  /api/health  ->  check the deployment is up and configured
```

## Quick start (about 15 minutes)

1. **Install** (Node 20+):
   ```bash
   cd backend
   npm install
   cp .env.example .env      # then paste your Anthropic key into .env
   ```
2. **Check it works offline** (no key needed):
   ```bash
   npm run test:smoke
   ```
3. **Deploy a mock first** so the extension team can start:
   ```bash
   npx vercel login
   npx vercel                # first time: link/create the project, accept defaults
   ```
   In the Vercel dashboard, open the project, go to Settings, then Environment Variables, and add `GRADER_MODE` = `mock`. Then run:
   ```bash
   npx vercel --prod
   ```
   Share `https://<your-project>.vercel.app` with the team. `/api/grade` now returns a fixed, correctly shaped response.
4. **Switch to real grading:** in Vercel, add `ANTHROPIC_API_KEY` = your key, change `GRADER_MODE` to `live`, and run `npx vercel --prod` again. Check `/api/health` shows `"mode":"live","hasApiKey":true`.
5. **Test grading quality:**
   ```bash
   npm run test:grading          # uses your local .env key
   npm run test:grading -- zh    # only cases whose id starts with "zh"
   BASE_URL=https://<your-project>.vercel.app npm run test:grading   # test the live deployment
   ```

## Try it with curl

```bash
curl -X POST https://<your-project>.vercel.app/api/grade \
  -H "Content-Type: application/json" \
  -d '{
    "installId": "demo",
    "lang": "ja",
    "level": "beginner",
    "situation": "The barista got your order wrong. Tell them politely.",
    "referenceAnswer": "すみません、これは注文したものと違います。",
    "answer": "これ、違うよ。",
    "inputMode": "text"
  }'
```

Example response:

```json
{
  "verdict": "almost",
  "modelAnswer": "すみません、これは注文したものと違います。",
  "romanization": "Sumimasen, kore wa chuumon shita mono to chigaimasu.",
  "notes": [{ "type": "tone", "issue": "...", "fix": "違います", "why": "..." }],
  "errorTags": ["formality"],
  "detailed": "...",
  "encouragement": "Nearly there. Just make it polite.",
  "source": "claude",
  "latencyMs": 2140
}
```

## For the extension team

- Import types from **`shared/schema.ts`** (`import type`). The backend validates with the same zod schemas, so the two sides cannot drift apart.
- `source` tells you where the grade came from: `"claude"` (real), `"fallback"` (Claude unavailable, so show a small "tutor unavailable" banner), or `"mock"`.
- Count `errorTags` locally for the weak-spots feature.
- Show `detailed` blurred as the Pro preview.
- Errors: `400` (bad request, with `issues`), `405` (wrong method), `429` (rate limited).

## Environment variables

| Name | Required | Default | What it does |
| --- | --- | --- | --- |
| `ANTHROPIC_API_KEY` | For live mode | none | Your key from console.anthropic.com |
| `GRADER_MODE` | No | `live` | `mock` returns a fixed response without calling Claude |
| `CLAUDE_MODEL` | No | `claude-haiku-5-5` | Model to use; check docs.claude.com for current names |
| `CLAUDE_EFFORT` | No | `low` | `low` / `medium` / `high`; low keeps replies fast |
| `ALLOWED_ORIGIN` | No | `*` | Lock CORS to `chrome-extension://<id>` later |
| `RATE_LIMIT_PER_10_MIN` | No | `40` | Requests per client IP per 10 minutes |
| `DAILY_GRADE_CAP` | No | `1500` | Grades per serverless instance per day (cost backstop) |

## How it works

- `api/grade.ts` validates the request (zod), applies the rate limit, and calls the grader.
- `lib/grader.ts` calls Claude with **structured output** (`output_config.format` with a JSON schema), so the reply is JSON in the right shape. It validates the reply again with zod, retries once on unusable output, and **never throws**: if Claude fails it returns a fallback grade (`source: "fallback"`). Empty answers are marked incorrect without an API call.
- `lib/prompt.ts` holds the system prompt (grading rules, output rules, 3 worked examples) and builds the per-request message, with each field in its own tag.
- `shared/schema.ts` is the single source of truth for the request and response formats and the fixed error-tag list. `lib/schema.ts` re-exports it and adds the JSON schema sent to Claude and `normalizeGrade()`.

## Tuning grading quality

1. Add cases to `tests/cases.json`: 20+ per language, covering exact answer, valid variant, wrong politeness, small grammar slip, wrong meaning, wrong language, gibberish and prompt injection.
2. Run `npm run test:grading` and read the failures.
3. Adjust the rules or examples in `lib/prompt.ts`. Valid variants marked "almost" are the most common failure; adding an example usually fixes it faster than adding a rule.
4. Re-run. Quote the final pass rate in the pitch (e.g. "graded 19 of 20 test answers correctly").

The test set has 38 cases covering Japanese, Mandarin, Korean, Thai and French. Extend it as you tune the prompt, and have a fluent speaker check the expected verdicts.

## Troubleshooting

- **Every response has `source: "fallback"`:** check the Vercel function logs (lines start with `[grade]`). Usually the key is missing or invalid, or the model name is wrong.
- **A 400 error mentioning `output_config` or `effort`:** the model doesn't support that option. Unset `CLAUDE_EFFORT`, or switch `CLAUDE_MODEL` to another current model.
- **CORS error in the extension:** make sure `ALLOWED_ORIGIN` is `*` or exactly matches `chrome-extension://<id>`.
- **Slow responses (over 3 seconds):** effort already defaults to `low`; check the model and your region's latency.
- **Before judging:** set a monthly spend limit in the Anthropic console.
