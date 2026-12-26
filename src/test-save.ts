import { pool } from "./db/neon";
import { evaluateAndSaveSplit } from "./db/save-evaluation";

async function main() {
  const saved = await evaluateAndSaveSplit({
    effectiveDateISO: "2027-03-01",
    regime: "regular",
    method: "pix",
    isB2BOperation: true,
  });

  console.log("SAVED_ROW:", saved.record);

  const recent = await pool.query(
    `SELECT id, effective_date::text, regime, split_eligible, credit_mode, reason
     FROM split_evaluations
     ORDER BY created_at DESC
     LIMIT 5`
  );
  console.log("RECENT_ROWS:", recent.rows);
}

main()
  .catch((err) => {
    console.error("SAVE_ERR:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });