import { pool } from "./neon";
import {
  evaluateSplitEligibility,
  type SplitEligibilityInput,
  type SplitEligibilityResult,
} from "../engine/split-eligibility";

export interface SavedEvaluationRecord {
  id: string;
  rule_version: string;
  effective_date: string;
  regime: string;
  payment_method: string | null;
  is_b2b: boolean;
  split_eligible: boolean;
  credit_mode: string;
  reason: string;
  created_at: string;
}

export async function evaluateAndSaveSplit(
  input: SplitEligibilityInput
): Promise<{ evaluation: SplitEligibilityResult; record: SavedEvaluationRecord }> {
  const evaluation = evaluateSplitEligibility(input);
  const isB2B = input.isB2BOperation ?? true;

  const { rows } = await pool.query<SavedEvaluationRecord>(
    `INSERT INTO split_evaluations (
      rule_version,
      effective_date,
      regime,
      payment_method,
      is_b2b,
      split_eligible,
      credit_mode,
      reason
    )
    VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8)
    RETURNING
      id::text,
      rule_version,
      effective_date::text,
      regime,
      payment_method,
      is_b2b,
      split_eligible,
      credit_mode,
      reason,
      created_at::text`,
    [
      evaluation.ruleVersion,
      evaluation.effectiveDateISO,
      input.regime,
      input.method ?? null,
      isB2B,
      evaluation.splitEligible,
      evaluation.creditMode,
      evaluation.reason,
    ]
  );

  return { evaluation, record: rows[0] };
}