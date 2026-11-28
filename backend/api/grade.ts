import type { VercelRequest, VercelResponse } from "@vercel/node";
import { GradeRequest } from "../lib/schema";
import { grade } from "../lib/grader";
import { readJsonBody, setCors } from "../lib/http";
import { isRateLimited } from "../lib/rateLimit";

/**
 * POST /api/grade
 * Body: GradeRequest (see lib/schema.ts). Returns GradeResult.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST" });

  const parsed = GradeRequest.safeParse(readJsonBody(req));
  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid request",
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }

  const key = parsed.data.installId || String(req.headers["x-forwarded-for"] || "anon");
  if (isRateLimited(key)) {
    return res.status(429).json({ error: "Too many requests. Try again in a few minutes." });
  }

  const result = await grade(parsed.data);
  return res.status(200).json(result);
}
