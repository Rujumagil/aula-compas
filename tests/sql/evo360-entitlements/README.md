# Candidate for separating Evo 360 review from training

The isolated SQL installs a server-only evaluator and a paid-course snapshot. It keeps existing entitlements untouched, starts no subscription, and isn't yet wired to RLS, an Edge Function or UI.

Expected access levels: `training` permits the existing active product/course for no more than 90 days; `review` is content-only after that time, with an explicit, verified snapshot that still matches the paid order and student/workspace; `none` denies access. An explicit snapshot is mandatory, not inferred from any historical manual enrollment. Refunds and suspensions deny review; no automatic historical backfill.

Before applying: confirm actual production schema/status contract and attestation producer from verified settlement, including complete installment reconciliation using a single trusted settlement record; test with a sanitized staging copy. Course read RLS/UI must call the adapter with server time; mutation of progress, submissions, evaluations and all laboratory endpoints must require `training` and applicable existing policy. Pin the current deployed LIA reserve function before widening RLS: its implementation is not present on this branch. Maintain its existing membership and quotas. Growth eligibility must be enforced atomically by Compás One/checkout, based on reconciled settlement, with a single verified redemption and no promotion stacking. This test does not authorize those steps or validate renewal, signup or deployed PostgREST.

Run on a disposable PostgreSQL database only: `psql -v ON_ERROR_STOP=1 "$TEST_DATABASE_URL" -f tests/sql/evo360-entitlements/fixture.sql -f docs/evo360-entitlements-candidate.sql -f tests/sql/evo360-entitlements/check.sql`.
