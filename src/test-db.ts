import fs from "fs";
import path from "path";
import { pool } from "./db/neon";

async function main() {
  const sqlPath = path.resolve(process.cwd(), "sql", "pilot-commands.sql");
  const fullSql = fs.readFileSync(sqlPath, "utf8");
  const [createTableSql] = fullSql.split(/;\s*\r?\n\s*SELECT\b/i);

  await pool.query(createTableSql);
  const ping = await pool.query<{ now: string; count: string }>(
    "SELECT NOW()::text AS now, COUNT(*)::text AS count FROM split_evaluations"
  );
  console.log("NEON_OK:", ping.rows[0]);
}

main()
  .catch((err) => {
    console.error("NEON_ERR:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
