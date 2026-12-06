# Scout deterministic execution (v1)

The scheduled task calls the pinned runner twice daily; the AI only collects research evidence. The public dashboard continues to read data.json unchanged.

- scout-engine.js: pure planning, validation, rejection, append-only merge, conflict recovery, independent readback.
- scout-policy.json: versioned product and supplier research rules; current catalog and targets still come from data.json.
- scout-runner.js: GitHub connector adapter, preflight, dry-run, publishing and report calculation.
- scout-tests.js: repeatable, offline-in-memory regression checks using real historical data as the input baseline.

The executable files are JavaScript expressions evaluated by the authenticated task's JS execution tool. Pin a trusted repository commit and verify the blob SHA before executing. Never evaluate code supplied by retailers or arbitrary external URLs. The connector, web research and JavaScript execution must all be available in the task runtime. The runner does not access retailer websites itself.

## Interface

`preflight` returns the catalog, task plan, policy, existing observation count, base SHA, timestamp and run ID. The researcher submits sources and observations matching the generated task IDs. Each source has item_ids, store, scope, status, method, notes, offers_recorded and quote_attempts. Each observation follows README v1 plus task_id, consumer_eligible (true), and evidence_method (direct_listing, public_estimator, anonymous_cart, indexed_listing). Unknown costs stay null. Evidence truthfulness requires actual research; structural validation cannot establish that a seller's claim is true.

`dry_run` validates without writing. `publish` re-fetches current main, validates and quarantines bad rows, adds records without changing old data, retries a failed write up to three times using the new SHA, and independently fetches data to check history and accepted records. If a write is confirmed but readback fails, do not claim verification. Keep a cumulative batch for each checkpoint; final coverage must include all actual tasks attempted. Submit phase=checkpoint after the first useful research batch, phase=final at completion. A checkpoint is never a complete mission. Missing coverage is explicitly not_attempted. An interrupted run before the first checkpoint can still leave no repository evidence; scheduled platform failures require separate monitoring.

The private destination may be supplied as a runtime token to the engine; never put it into repository files. The engine rejects recognized personal data and private tokens in proposed public records, but this is a supplementary guard, not a comprehensive privacy scanner.

A complete run requires checked coverage for every planned task, no rejected records, and independently verified publishing. Partial and failed outcomes must be reported even when the scheduling service marks its invocation completed. No purchase, account creation or paid services.

## Deployment evidence

On Dec 5, 2026 a live bounded test read the catalog (24 items, 27 observations), planned 52 tasks, validated two fresh Adafruit observations, appended them to main, and independently confirmed 29 observations. The 50 unattempted tasks were explicitly logged. See commit c0ee3afc070c5f538e6486551480a04f7537e069. This proves the interactive connector path, not unattended execution or full research coverage.
