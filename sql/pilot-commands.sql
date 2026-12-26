CREATE TABLE IF NOT EXISTS split_evaluations (
  id BIGSERIAL PRIMARY KEY,
  rule_version TEXT NOT NULL,
  effective_date DATE NOT NULL,
  regime TEXT NOT NULL,
  payment_method TEXT,
  is_b2b BOOLEAN NOT NULL DEFAULT TRUE,
  split_eligible BOOLEAN NOT NULL,
  credit_mode TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

SELECT id, effective_date, regime, split_eligible, credit_mode, reason, created_at
FROM split_evaluations
ORDER BY created_at DESC
LIMIT 20;
