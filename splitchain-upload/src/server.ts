import "dotenv/config";
import http from "node:http";
import { StringDecoder } from "node:string_decoder";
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

class InvalidJsonError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidJsonError";
  }
}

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

function sendJson(res: http.ServerResponse, statusCode: number, body: unknown) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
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
    const chunks: Buffer[] = [];
    const decoder = new StringDecoder("utf8");
    let raw = "";

    req.on("data", (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, "utf8");
      chunks.push(buf);
      raw += decoder.write(buf);
    });

    req.on("end", () => {
      raw += decoder.end();
      const text = (raw.length > 0 ? raw : Buffer.concat(chunks).toString("utf8"))
        .replace(/^\uFEFF/, "")
        .trim();
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch (err) {
        const msg = err instanceof Error ? err.message : "JSON inválido";
        reject(new InvalidJsonError(`JSON inválido: ${msg}`));
      }
    });

    req.on("error", reject);
  });
}

async function ensureBatchesTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS pilot_batches (
      id SERIAL PRIMARY KEY,
      cnpj VARCHAR(14) NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'SIMULATED',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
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
      sendJson(res, 200, { ok: true, ...result.rows[0] });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: (err as Error).message });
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
        sendJson(res, 400, {
          ok: false,
          error: "Filtro setor inválido. Use: industria, comercio ou servicos.",
        });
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

      sendJson(res, 200, { ok: true, count: result.rows.length, items: result.rows });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: (err as Error).message });
    }
    return;
  }

  if (req.method === "POST" && pathname === "/api/pilot/leads") {
    try {
      const payload = (await readJsonBody(req)) as Record<string, unknown>;
      const rawSector = payload.setor ?? payload.sector;
      const setor = normalizeSector(rawSector);

      if (!setor) {
        sendJson(res, 400, {
          ok: false,
          error: "Campo setor obrigatório. Use: industria, comercio ou servicos.",
        });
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
      sendJson(res, 201, { ok: true, logged: true, setor });
    } catch (err) {
      if (err instanceof InvalidJsonError) {
        sendJson(res, 400, { ok: false, error: err.message });
        return;
      }
      sendJson(res, 500, { ok: false, error: (err as Error).message });
    }
    return;
  }

  if (pathname === "/api/batches" && req.method === "GET") {
    try {
      await ensureBatchesTable();
      const result = await pool.query(
        "SELECT id, cnpj, status, created_at FROM pilot_batches ORDER BY id DESC LIMIT 20"
      );
      sendJson(res, 200, { ok: true, batches: result.rows });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: (err as Error).message });
    }
    return;
  }

  if (pathname === "/api/batches" && req.method === "POST") {
    let body: { cnpj?: unknown };
    try {
      const parsed = await readJsonBody(req);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        sendJson(res, 400, { ok: false, error: "Corpo JSON deve ser um objeto" });
        return;
      }
      body = parsed as { cnpj?: unknown };
    } catch (err) {
      if (err instanceof InvalidJsonError) {
        sendJson(res, 400, { ok: false, error: err.message });
        return;
      }
      sendJson(res, 500, { ok: false, error: (err as Error).message });
      return;
    }

    const rawCnpj = String(body.cnpj ?? "").replace(/\D/g, "");
    if (rawCnpj.length !== 14) {
      sendJson(res, 400, { ok: false, error: "CNPJ deve ter 14 dígitos" });
      return;
    }

    try {
      await ensureBatchesTable();
      const result = await pool.query(
        "INSERT INTO pilot_batches (cnpj, status) VALUES ($1, 'SIMULATED') RETURNING id, cnpj, status, created_at",
        [rawCnpj]
      );
      sendJson(res, 201, { ok: true, batch: result.rows[0] });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: (err as Error).message });
    }
    return;
  }

  sendJson(res, 404, { ok: false, error: "Not found" });
});

const port = Number(process.env.PORT ?? 3000);
server.listen(port, () => {
  console.log(`SplitChain pilot API em http://localhost:${port}`);
});
