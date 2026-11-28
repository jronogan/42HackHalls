import type { VercelRequest, VercelResponse } from "@vercel/node";
import { env } from "./env";

/**
 * CORS for the extension. "*" is fine for the hackathon (no cookies or logins).
 * To lock it down later, set ALLOWED_ORIGIN=chrome-extension://<your-extension-id>.
 */
export function setCors(req: VercelRequest, res: VercelResponse): void {
  const allowed = env("ALLOWED_ORIGIN") || "*";
  const origin = req.headers.origin;
  if (allowed === "*") {
    res.setHeader("Access-Control-Allow-Origin", "*");
  } else if (origin && allowed.split(",").map((s) => s.trim()).includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Max-Age", "86400");
}

/** Vercel usually parses JSON bodies already; this also handles string bodies. */
export function readJsonBody(req: VercelRequest): unknown {
  const body = req.body;
  if (typeof body === "string") {
    try {
      return JSON.parse(body);
    } catch {
      return undefined;
    }
  }
  return body;
}
