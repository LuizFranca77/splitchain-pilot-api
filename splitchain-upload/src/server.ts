import "dotenv/config";
import crypto from "node:crypto";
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
  "https://speedsplittax.netlify.app",
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5500",
]);

interface XmlDocInput {
  accessKey?: unknown;
  access_key?: unknown;
  xmlContent?: unknown;
  xml_content?: unknown;
  status?: unknown;
}

interface BatchBody {
  cnpj?: unknown;
  idempotency_key?: unknown;
  documents?: unknown;
  regulatoryAnchor?: unknown;
  regimeFlags?: unknown;
}

class InvalidJsonError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidJsonError";
  }
}

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function setCorsHeaders(req: http.IncomingMessage, res: http.ServerResponse) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, Idempotency-Key"
  );
  res.setHeader("Access-Control-Max-Age", "86400");
}

function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  body: unknown,
  extraHeaders?: Record<string, string>
) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    ...(extraHeaders ?? {}),
  });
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

function extractIdempotencyKey(
  req: http.IncomingMessage,
  body: BatchBody
): string | null {
  const headerVal = req.headers["idempotency-key"];
  const raw = Array.isArray(headerVal)
    ? headerVal[0]
    : headerVal ?? body.idempotency_key;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 128) : null;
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
      idempotency_key VARCHAR(128),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    ALTER TABLE pilot_batches
      ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(128);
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
      sendJson(res, 200, { ok: true, ...result.rows[0] }, { "Cache-Control": "no-store" });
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

      sendJson(
        res,
        200,
        { ok: true, count: result.rows.length, items: result.rows },
        { "Cache-Control": "no-store" }
      );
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
        `SELECT id, cnpj, status, idempotency_key, created_at
         FROM pilot_batches
         ORDER BY id DESC
         LIMIT 20`
      );
      sendJson(
        res,
        200,
        { ok: true, batches: result.rows },
        { "Cache-Control": "no-store" }
      );
    } catch (err) {
      sendJson(res, 500, { ok: false, error: (err as Error).message });
    }
    return;
  }

  if (pathname === "/api/batches" && req.method === "POST") {
    let body: BatchBody;
    try {
      const parsed = await readJsonBody(req);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        sendJson(res, 400, { ok: false, error: "Corpo JSON deve ser um objeto" });
        return;
      }
      body = parsed as BatchBody;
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

    const idempotencyKey = extractIdempotencyKey(req, body);
    const docs: XmlDocInput[] = Array.isArray(body.documents) ? body.documents : [];

    let client;
    try {
      await ensureBatchesTable();
      client = await pool.connect();

      await client.query("BEGIN");
      await client.query("SET LOCAL lock_timeout = '3s'");
      await client.query("SET LOCAL statement_timeout = '15s'");

      if (idempotencyKey) {
        const existing = await client.query(
          `SELECT id, cnpj, status, idempotency_key, created_at
           FROM pilot_batches
           WHERE idempotency_key = $1`,
          [idempotencyKey]
        );

        if (existing.rowCount && existing.rows[0].cnpj !== rawCnpj) {
          await client.query("ROLLBACK");
          sendJson(res, 409, {
            ok: false,
            error: "IDEMPOTENCY_KEY_CONFLICT",
            message: "Idempotency-Key já utilizada com outro CNPJ.",
          });
          return;
        }

        if (existing.rowCount) {
          const existingBatch = existing.rows[0];
          await client.query(
            `INSERT INTO pilot_audit_logs (batch_id, event_type, details)
             VALUES ($1, $2, $3::jsonb)`,
            [
              existingBatch.id,
              "IDEMPOTENT_REPLAY",
              JSON.stringify({ idempotencyKey, cnpj: rawCnpj }),
            ]
          );
          await client.query("COMMIT");
          sendJson(res, 200, {
            ok: true,
            batch: existingBatch,
            idempotentReplay: true,
          });
          return;
        }
      }

      const inserted = await client.query(
        `INSERT INTO pilot_batches (cnpj, status, idempotency_key)
         VALUES ($1, 'SIMULATED', $2)
         RETURNING id, cnpj, status, idempotency_key, created_at`,
        [rawCnpj, idempotencyKey]
      );
      const batchRow = inserted.rows[0];

      const docSummary: Array<{
        accessKey: string | null;
        xmlHash: string;
        deduplicated: boolean;
      }> = [];

      for (const doc of docs) {
        const rawXml = doc.xmlContent ?? doc.xml_content;
        if (typeof rawXml !== "string" || rawXml.trim().length === 0) continue;

        const xmlHash = sha256(rawXml);
        const rawKey = doc.accessKey ?? doc.access_key;
        const accessKey =
          typeof rawKey === "string" && rawKey.trim().length > 0
            ? rawKey.trim().slice(0, 64)
            : null;
        const docStatus =
          typeof doc.status === "string" && doc.status.trim().length > 0
            ? doc.status.trim().slice(0, 32)
            : "PARSED";

        const docRes = await client.query(
          `INSERT INTO pilot_xml_documents (batch_id, access_key, xml_hash, status)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (batch_id, xml_hash) WHERE xml_hash IS NOT NULL
           DO NOTHING
           RETURNING id, access_key, xml_hash`,
          [batchRow.id, accessKey, xmlHash, docStatus]
        );

        docSummary.push({
          accessKey,
          xmlHash,
          deduplicated: docRes.rowCount === 0,
        });
      }

      await client.query(
        `INSERT INTO pilot_audit_logs (batch_id, event_type, details)
         VALUES ($1, $2, $3::jsonb)`,
        [
          batchRow.id,
          "BATCH_CREATED",
          JSON.stringify({
            idempotencyKey,
            regulatoryAnchor: body.regulatoryAnchor ?? "2027-03-01",
            regimeFlags: body.regimeFlags ?? null,
            documentsReceived: docs.length,
            documentsInserted: docSummary.filter((d) => !d.deduplicated).length,
          }),
        ]
      );

      await client.query("COMMIT");
      sendJson(res, 201, {
        ok: true,
        batch: batchRow,
        documents: docSummary,
        idempotentReplay: false,
      });
    } catch (err: unknown) {
      if (client) {
        await client.query("ROLLBACK").catch(() => {});
      }

      const pgErr = err as { code?: string; constraint?: string; message?: string };
      if (pgErr?.code === "23505") {
        const constraint = String(pgErr.constraint ?? "");
        if (constraint.includes("access_key")) {
          sendJson(res, 409, {
            ok: false,
            error: "DUPLICATE_ACCESS_KEY",
            message: "Chave de acesso XML já registrada neste lote.",
          });
          return;
        }
        sendJson(res, 409, {
          ok: false,
          error: "DUPLICATE_IDEMPOTENCY_KEY",
          message: "Requisição concorrente ou duplicada com a mesma Idempotency-Key.",
        });
        return;
      }

      sendJson(res, 500, { ok: false, error: pgErr?.message ?? "Erro interno" });
    } finally {
      client?.release();
    }
    return;
  }

  sendJson(res, 404, { ok: false, error: "Not found" });
});

const port = Number(process.env.PORT ?? 3000);
server.listen(port, () => {
  console.log(`SplitChain pilot API em http://localhost:${port}`);
});
