import type { VercelRequest, VercelResponse } from "@vercel/node";
import { setCors } from "../lib/http";

/** GET /api/health: quick check that the deployment is up and configured. */
export default function handler(req: VercelRequest, res: VercelResponse) {
  setCors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  return res.status(200).json({
    ok: true,
    mode: process.env.GRADER_MODE === "mock" ? "mock" : "live",
    model: process.env.CLAUDE_MODEL || "claude-haiku-5-5",
    hasApiKey: Boolean(process.env.ANTHROPIC_API_KEY),
  });
}
