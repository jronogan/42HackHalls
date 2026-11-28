/**
 * Offline smoke test: calls the /api/grade handler directly with fake
 * requests. Needs no API key or network. Run with: npm run test:smoke
 */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import gradeHandler from "../api/grade";
import healthHandler from "../api/health";
import { GradeResponse } from "../lib/schema";

type Captured = { status: number; body: unknown; headers: Record<string, string> };

function fakeRes(): { res: VercelResponse; out: Captured } {
  const out: Captured = { status: 200, body: undefined, headers: {} };
  const res = {
    setHeader(k: string, v: string) {
      out.headers[k.toLowerCase()] = v;
      return res;
    },
    status(code: number) {
      out.status = code;
      return res;
    },
    json(body: unknown) {
      out.body = body;
      return res;
    },
    end() {
      return res;
    },
  } as unknown as VercelResponse;
  return { res, out };
}

function fakeReq(method: string, body?: unknown): VercelRequest {
  return { method, body, headers: { origin: "chrome-extension://test" } } as unknown as VercelRequest;
}

const sample = {
  installId: "smoke",
  lang: "ja",
  level: "beginner",
  situation: "The barista got your order wrong. Tell them politely.",
  referenceAnswer: "すみません、これは注文したものと違います。",
  answer: "これ、違うよ。",
  inputMode: "text",
};

let failed = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) {
    failed++;
    if (detail !== undefined) console.log("      ", JSON.stringify(detail));
  }
}

async function call(handler: (req: VercelRequest, res: VercelResponse) => unknown, req: VercelRequest) {
  const { res, out } = fakeRes();
  await handler(req, res);
  return out;
}

async function main() {
  // 1. Health
  let out = await call(healthHandler, fakeReq("GET"));
  check("health returns ok", out.status === 200 && (out.body as { ok: boolean }).ok === true, out.body);

  // 2. CORS preflight
  out = await call(gradeHandler, fakeReq("OPTIONS"));
  check("OPTIONS returns 204 with CORS header", out.status === 204 && out.headers["access-control-allow-origin"] === "*", out);

  // 3. Wrong method
  out = await call(gradeHandler, fakeReq("GET"));
  check("GET /api/grade returns 405", out.status === 405, out);

  // 4. Invalid body
  out = await call(gradeHandler, fakeReq("POST", { lang: "ja" }));
  check("missing fields return 400 with issues", out.status === 400, out.body);

  // 5. Too-long answer
  out = await call(gradeHandler, fakeReq("POST", { ...sample, answer: "あ".repeat(301) }));
  check("answer over 300 chars returns 400", out.status === 400, out.body);

  // 6. String body (some clients send text)
  process.env.GRADER_MODE = "mock";
  out = await call(gradeHandler, fakeReq("POST", JSON.stringify(sample)));
  check("string JSON body is accepted", out.status === 200, out.body);

  // 7. Mock mode matches the response schema
  out = await call(gradeHandler, fakeReq("POST", sample));
  const mockBody = out.body as { source: string };
  check("mock mode returns a schema-valid response", out.status === 200 && GradeResponse.safeParse(out.body).success && mockBody.source === "mock", out.body);

  // 8. No API key: falls back instead of crashing
  delete process.env.GRADER_MODE;
  const savedKey = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  out = await call(gradeHandler, fakeReq("POST", { ...sample, installId: "smoke-2" }));
  const fb = out.body as { source: string };
  check("missing key returns a schema-valid fallback", out.status === 200 && fb.source === "fallback" && GradeResponse.safeParse(out.body).success, out.body);

  // 9. Fallback marks an exact match as correct
  out = await call(gradeHandler, fakeReq("POST", { ...sample, installId: "smoke-3", answer: sample.referenceAnswer }));
  check("fallback: exact match is correct", (out.body as { verdict: string }).verdict === "correct", out.body);

  // 10. Empty answer short-circuits to incorrect
  out = await call(gradeHandler, fakeReq("POST", { ...sample, installId: "smoke-4", answer: "   " }));
  check("empty answer is incorrect without an API call", (out.body as { verdict: string }).verdict === "incorrect", out.body);
  if (savedKey) process.env.ANTHROPIC_API_KEY = savedKey;

  // 11. Rate limit
  process.env.GRADER_MODE = "mock";
  process.env.RATE_LIMIT_PER_10_MIN = "3";
  let last = 0;
  for (let i = 0; i < 4; i++) last = (await call(gradeHandler, fakeReq("POST", { ...sample, installId: "smoke-rl" }))).status;
  check("4th request within the limit window returns 429", last === 429, last);

  console.log(failed ? `\n${failed} check(s) failed` : "\nAll smoke checks passed");
  process.exit(failed ? 1 : 0);
}

main();
