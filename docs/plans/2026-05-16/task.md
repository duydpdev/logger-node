# Tasks 2026-05-16

## 01_logger-v1-hardening

> Spec: `docs/specs/2026-05-16/01_logger-v1-hardening-brainstorm.md`
> Plan: `docs/plans/2026-05-16/01_logger-v1-hardening.md`
> Mode: TDD. Breaking release. Version bump path: `1.0.0-DEV.4` → `1.0.0-DEV.5` → `1.0.0`.

### Phase 1 — P0 Correctness / Safety (Breaking) — post-red-team

- [ ] Task 1.1: Migrate masking → pino `redact` + `formatters.log` deep-walk hook + `DEFAULT_REDACT_PATHS` for header secrets. Delete `MaskingSessionService`. Regression tests at depth 1, 2, 3 (per RT2). Both-halves assertion structure (per RT14).
- [ ] Task 1.2: Fold `RequestInformationService` into `RequestContext` — `{ rid, userId? }` ONLY (no accessToken per RT3). Drop userId resolution from `_emit` (per RT5). Delete `lib/request-information/`.
- [ ] Task 1.3: Replace eager `commonLogger` singleton with `createLogger()` factory + `getDefaultLogger()` first-call-wins. Export `_resetDefaultLoggerForTest`. Lazy-init integration test (per RT11+AD8).
- [ ] Task 1.4: `error()` signature break — Error / string (deprecated bridge with warn) / BaseLogParams branching. Auto-extract stack from Error via `_serializeErrors`.
- [ ] Task 1.5: Drop `getFileLine` + `functionDepth` API. Verify via `git grep -nE "functionDepth" lib/` → zero (per RT15).
- [ ] Task 1.6: Stop pre-stringifying bodies/payloads in specialized loggers (per RT1). Sanitize URL query strings from `msg` (per RT8). Sanitize control chars in `errMessage`.
- [ ] Task 1.7: Migrate all specialized-logger specs + decorator spec to new constructor signatures and `getDefaultLogger` mock (per RT13+RT11).

### Phase 2 — Architecture Cleanup

- [ ] Task 2.1: Child loggers per module — `logger.pinoLogger.child({ module })`. Drop `module` field from per-call params.
- [ ] Task 2.2: Extract shared `getErrorMessage()` to `utils/helper-functions.ts`. Remove duplicates from http/rabbitmq services.
- [ ] Task 2.3: Add barrel `index.ts` to `http-client/`, `http-interceptor/`, `rabbitmq-client/`, `rabbitmq-interceptor/`. Switch `lib/index.ts` to barrel imports.
- [ ] Task 2.4: Remove dead `reflect-metadata` peer dep.
- [ ] Task 2.5: Drop `configure()` entirely (per RT7). `pinoLogger` → TS `readonly`. No mid-life reconfig.

### Phase 3 — Polish

- [ ] Task 3.1: Vitest coverage thresholds 80% (statements/branches/functions/lines).
- [ ] Task 3.2: `http-client.fail` policy — any non-2xx → `warn`.
- [ ] Task 3.3: RID via `crypto.randomUUID()`. Narrow `Rid = string` (drop `number` union, per RT10). DB migration recipe for INT/BIGINT consumers.
- [ ] Task 3.4: `use-logger` decorator logs truncated/redacted args.

### Phase 4 — Docs / Hygiene

- [ ] Task 4.1: Rewrite `.claude/CLAUDE.md` — drop kafka/mqtt/db/ftp, fix commands, fix log format.
- [ ] Task 4.2: Update `.claude/rules/architecture.md` + `coding-standards.md` — child-logger pattern, drop `functionDepth: 1` mandate.
- [ ] Task 4.3: Create root `README.md` — install, usage, config, migration.
- [ ] Task 4.4: Create `docs/system-architecture.md`, `code-standards.md`, `codebase-summary.md`.
- [ ] Task 4.5: CHANGELOG v1.0.0 migration guide — 11 items (masking, RequestInformationService, userId auto-resolution, singleton, configure removal, error signature, functionDepth, module field shape, body shape, Rid type, MaskingSessionService delete). Smoke-test in sample NestJS app. Bump `1.0.0-DEV.5` → `1.0.0`.

### Final Verification

- [ ] Run full `yarn build && yarn test:coverage` — green, ≥80% coverage.
- [ ] Manual smoke test of public API per README examples.
- [ ] Bump to `1.0.0` after user approval.
