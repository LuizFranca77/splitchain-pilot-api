import http from "http";
import { pool } from "./db/neon";
import { evaluateAndSaveSplit } from "./db/save-evaluation";
import { resolveBenefitPrecedenceArt7A } from "./engine/benefit-resolver";
import type { BenefitCode } from "./config/tax-rules";
import type { SplitEligibilityInput } from "./engine/split-eligibility";

const port = Number(process.env.PORT ?? 3000);

function sendJson(res: http.ServerResponse, status: number, payload: unknown) {
const body = JSON.stringify(payload, null, 2);
res.writeHead(status, {
"Content-Type": "application/json; charset=utf-8",
"Content-Length": Buffer.byteLength(body),
});
res.end(body);
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
return new Promise((resolve, reject) => {
let raw = "";
req.on("data", (chunk) => {
  raw += chunk;
  if (raw.length > 1_000_000) {
    req.destroy();
    reject(new Error("Payload too large"));
  }
});
req.on("end", () => {
  if (!raw.trim()) return resolve({});
  try {
    resolve(JSON.parse(raw) as Record<string, unknown>);
  } catch {
    reject(new Error("Invalid JSON body"));
  }
});
req.on("error", reject);
});
}

const server = http.createServer(async (req, res) => {
const method = req.method ?? "GET";
const parsedUrl = new URL(req.url ?? "/", `http://localhost:${port}`);
const url = parsedUrl.pathname;

try {
if (method === "GET" && url === "/health") {
  const { rows } = await pool.query<{ now: string }>("SELECT NOW()::text AS now");
  return sendJson(res, 200, { ok: true, dbTime: rows[0].now });
}

if (method === "GET" && url === "/evaluations") {
  const rawLimit = Number(parsedUrl.searchParams.get("limit") ?? "20");
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100)
    : 20;

  const { rows } = await pool.query(
    `SELECT
      id::text,
      rule_version,
      effective_date::text,
      regime,
      payment_method,
      is_b2b,
      split_eligible,
      credit_mode,
      reason,
      created_at::text
    FROM split_evaluations
    ORDER BY created_at DESC, id DESC
    LIMIT $1`,
    [limit]
  );
  return sendJson(res, 200, { count: rows.length, rows });
}

if (method === "POST" && url === "/evaluate") {
  const body = await readJsonBody(req);
  if (typeof body.effectiveDateISO !== "string" || typeof body.regime !== "string") {
    return sendJson(res, 400, {
      error: "effectiveDateISO (string) and regime (string) are required",
    });
  }

  const splitInput = body as unknown as SplitEligibilityInput;
  const saved = await evaluateAndSaveSplit(splitInput);

  let benefitResolution = null;
  if (Array.isArray(body.applicableBenefits) && body.applicableBenefits.length > 0) {
    benefitResolution = resolveBenefitPrecedenceArt7A({
      issueDateISO:
        typeof body.issueDateISO === "string" ? body.issueDateISO : splitInput.effectiveDateISO,
      paymentDateISO:
        typeof body.paymentDateISO === "string" ? body.paymentDateISO : undefined,
      applicableBenefits: body.applicableBenefits as BenefitCode[],
    });
  }

  return sendJson(res, 200, {
    ...saved,
    benefitResolution,
  });
}

return sendJson(res, 404, { error: "Not found" });
} catch (err) {
const message = err instanceof Error ? err.message : "Internal server error";
return sendJson(res, 500, { error: message });
}
});

server.listen(port, () => {
console.log(`SERVER_OK: http://localhost:${port}`);
});