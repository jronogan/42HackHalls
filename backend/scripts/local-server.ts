/**
 * Local dev server that runs the api/*.ts handlers with plain Node http,
 * so you can try the backend with the extension without a Vercel login.
 *
 *   npm run dev:local            # http://localhost:3000
 *   PORT=4000 npm run dev:local
 *
 * Reads .env like the tests do. For deployment, use Vercel as in the README.
 */
import "dotenv/config";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import gradeHandler from "../api/grade";
import healthHandler from "../api/health";

type Handler = (req: VercelRequest, res: VercelResponse) => unknown;

const routes: Record<string, Handler> = {
  "/api/grade": gradeHandler,
  "/api/health": healthHandler,
};

const MAX_BODY_BYTES = 64 * 1024;

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("Body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

/** Adds the small part of the Vercel response API the handlers use. */
function adaptResponse(res: ServerResponse): VercelResponse {
  const vres = res as unknown as VercelResponse;
  vres.status = (code: number) => {
    res.statusCode = code;
    return vres;
  };
  vres.json = (body: unknown) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(body));
    return vres;
  };
  return vres;
}

const server = createServer(async (req, res) => {
  const started = Date.now();
  const path = new URL(req.url ?? "/", "http://localhost").pathname.replace(/\/+$/, "");
  const handler = routes[path];
  const vres = adaptResponse(res);

  try {
    if (!handler) {
      vres.status(404).json({ error: `No route for ${path || "/"}` });
    } else {
      const raw = req.method === "POST" ? await readBody(req) : "";
      let body: unknown = undefined;
      if (raw) {
        try {
          body = JSON.parse(raw);
        } catch {
          body = raw; // readJsonBody() handles (and rejects) bad strings
        }
      }
      const vreq = Object.assign(req, { body, query: {}, cookies: {} }) as unknown as VercelRequest;
      await handler(vreq, vres);
    }
  } catch (err) {
    console.error("[local-server]", err);
    if (!res.headersSent) vres.status(500).json({ error: "Internal error" });
  } finally {
    console.log(`${req.method} ${path || "/"} -> ${res.statusCode} (${Date.now() - started} ms)`);
  }
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => {
  const mode = process.env.GRADER_MODE?.trim() === "mock" ? "mock" : "live";
  console.log(`Grading API on http://localhost:${port}  (mode: ${mode}, key set: ${Boolean(process.env.ANTHROPIC_API_KEY)})`);
  console.log(`Health check: http://localhost:${port}/api/health`);
});
