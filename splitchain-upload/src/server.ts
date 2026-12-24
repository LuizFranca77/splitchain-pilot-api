import "dotenv/config";
import http from "node:http";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

const ALLOWED_SECTORS = new Set(["industria", "comercio", "servicos"]);
const ALLOWED_ORIGINS = new Set([
  "https://luminous-mochi-31f6ab.netlify.app",
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5500",
]);

function setCorsHeaders(req: http.IncomingMessage, res: http.ServerResponse) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Max-Age", "86400");
}

function normalizeSector(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return ALLOWED_SECTORS.has(cleaned) ? cleaned : null;
}

function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url ?? "/", "http://localhost");
  const pathname = parsedUrl.pathname;

  if (req.method === "GET" && pathname === "/health") {
    try {
      const result = await pool.query("SELECT current_database() AS db, NOW() AS now");
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, ...result.rows[0] }));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: (err as Error).message }));
    }
    return;
  }

  if (req.method === "GET" && pathname === "/api/pilot/leads") {
    try {
      const rawLimit = Number(parsedUrl.searchParams.get("limit") ?? "20");
      const limit = Number.isFinite(rawLimit)
        ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100)
        : 20;

      const sectorFilterRaw = parsedUrl.searchParams.get("setor");
      const sectorFilter = sectorFilterRaw ? normalizeSector(sectorFilterRaw) : null;
      if (sectorFilterRaw && !sectorFilter) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            ok: false,
            error: "Filtro setor inválido. Use: industria, comercio ou servicos.",
          })
        );
        return;
      }

      const result = sectorFilter
        ? await pool.query(
            `SELECT id, event_type, details, details->>'setor' AS setor
             FROM pilot_audit_logs
             WHERE details->>'setor' = $1
             ORDER BY id DESC
             LIMIT $2`,
            [sectorFilter, limit]
          )
        : await pool.query(
            `SELECT id, event_type, details, details->>'setor' AS setor
             FROM pilot_audit_logs
             ORDER BY id DESC
             LIMIT $1`,
            [limit]
          );

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, count: result.rows.length, items: result.rows }));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: (err as Error).message }));
    }
    return;
  }

  if (req.method === "POST" && pathname === "/api/pilot/leads") {
    try {
      const payload = (await readJsonBody(req)) as Record<string, unknown>;
      const rawSector = payload.setor ?? payload.sector;
      const setor = normalizeSector(rawSector);

      if (!setor) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            ok: false,
            error: "Campo setor obrigatório. Use: industria, comercio ou servicos.",
          })
        );
        return;
      }

      const normalizedPayload = {
        ...payload,
        setor,
        platform: "SplitChain",
      };

      await pool.query(
        `INSERT INTO pilot_audit_logs (event_type, details)
         VALUES ($1, $2::jsonb)`,
        ["PILOT_LEAD_RECEIVED", JSON.stringify(normalizedPayload)]
      );
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, logged: true, setor }));
    } catch (err) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: (err as Error).message }));
    }
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ ok: false, error: "Not found" }));
});

const port = Number(process.env.PORT ?? 3000);
server.listen(port, () => {
  console.log(`SplitChain pilot API em http://localhost:${port}`);
});
