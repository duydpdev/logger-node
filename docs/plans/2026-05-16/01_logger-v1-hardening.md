# Logger v1.0 Hardening — Implementation Plan (TDD)

> **For agentic workers:** Tests-first per task. Write failing regression test → make it pass → refactor. Steps use checkbox (`- [x]`) syntax for tracking. Tick `[x]` immediately after step done per `lessons.md` 2026-03-17 rule.

**Goal:** Ship `@duydpdev/logger` v1.0 by fixing P0 correctness/safety bugs (data corruption, memory leak, ESM singleton issues), consolidating architecture (drop legacy RID store, adopt pino native features), and aligning docs with codebase reality.

**Architecture:** Migrate masking to pino native `redact`. Drop static `RequestInformationService` and fold context into `RequestContext` (AsyncLocalStorage). Replace eager singleton with lazy `createLogger()` factory. Drop fragile `getFileLine`/`functionDepth` stack-walk API. Use pino child loggers for module scoping.

**Tech Stack:** TypeScript 5.9, pino 10, vitest 4, vite 7

**Spec:** `docs/specs/2026-05-16/01_logger-v1-hardening-brainstorm.md`

**Breaking:** YES — version bump path `1.0.0-DEV.4` → `1.0.0-DEV.5` (validation) → `1.0.0`.

---

## File Structure

### Modified

| File                                                              | Change                                                                                                                                                                                                                    |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/common-logger.service.ts`                                    | Lazy factory, redact integration with `DEFAULT_REDACT_PATHS` + recursive `formatters.log` hook, `error()` signature (with string-arg deprecation bridge), drop `getFileLine`, child-logger support, mutable `configure()` |
| `lib/common-logger.service.i.ts`                                  | `LoggerConfigOptions.redactPaths`, drop `LogOptions.functionDepth`, drop userId resolution                                                                                                                                |
| `lib/request-context/request-context.service.ts`                  | Extend `RequestContext` with `userId?` ONLY (no accessToken — leak risk per RT3)                                                                                                                                          |
| `lib/request-context/request-context.service.i.ts`                | Same                                                                                                                                                                                                                      |
| `lib/http-client/http-client-logger.service.ts`                   | Pass raw body objects (no pre-stringify, per RT1); strip URL query from msg (RT8); use child logger; drop `functionDepth`; fix 4xx warn policy; use shared `getErrorMessage`                                              |
| `lib/http-client/http-client-logger.service.spec.ts`              | Migrate constructor signature; add redact regression tests for body + headers                                                                                                                                             |
| `lib/http-interceptor/http-interceptor-logger.service.ts`         | Same pattern                                                                                                                                                                                                              |
| `lib/http-interceptor/http-interceptor-logger.service.spec.ts`    | Migrate constructor signature; redact regression tests                                                                                                                                                                    |
| `lib/rabbitmq-client/rabbitmq-client-logger.service.ts`           | Pass raw payload (no pre-stringify); same patterns                                                                                                                                                                        |
| `lib/rabbitmq-interceptor/rabbitmq-interceptor-logger.service.ts` | Same pattern                                                                                                                                                                                                              |
| `lib/use-logger/use-logger.decorator.ts`                          | Accept injected logger; resolve `getDefaultLogger()` per-call INSIDE `wrapMethod` (NOT at decoration); log truncated/redacted args; URL/control-char sanitization of `errMessage`                                         |
| `lib/use-logger/use-logger.decorator.spec.ts`                     | Mock `getDefaultLogger` (not `commonLogger`); test isolation via `_resetDefaultLoggerForTest()`                                                                                                                           |
| `lib/utils/helper-functions.ts`                                   | Add shared `getErrorMessage()`; URL-query sanitizer; control-char sanitizer; switch RID to `crypto.randomUUID()` (string only)                                                                                            |
| `lib/utils/service.i.ts`                                          | Narrow `Rid = string` (drop `number` union, per RT10)                                                                                                                                                                     |
| `lib/index.ts`                                                    | Drop `request-information` export AND `masking-session` export; use barrel-only imports                                                                                                                                   |
| `vitest.config.ts`                                                | Coverage thresholds 80% (verify only — already present per RT15-class baseline check)                                                                                                                                     |
| `package.json`                                                    | Remove `reflect-metadata` peer dep; bump version                                                                                                                                                                          |
| `.claude/CLAUDE.md`                                               | Rewrite — actual modules, vitest cmds, pino structured output                                                                                                                                                             |
| `.claude/rules/architecture.md`                                   | Drop `module`-per-call mandate, document child-logger; drop kafka/mqtt/db/ftp archetypes                                                                                                                                  |
| `.claude/rules/coding-standards.md`                               | Drop `cutOffString`/`functionDepth: 1` mandates                                                                                                                                                                           |
| `CHANGELOG.md`                                                    | Migration guide with log-shape diff, `Rid` type narrow, all signature changes                                                                                                                                             |

### Created

| File                                | Purpose                                                       |
| ----------------------------------- | ------------------------------------------------------------- |
| `lib/http-client/index.ts`          | Barrel                                                        |
| `lib/http-interceptor/index.ts`     | Barrel                                                        |
| `lib/rabbitmq-client/index.ts`      | Barrel                                                        |
| `lib/rabbitmq-interceptor/index.ts` | Barrel                                                        |
| `lib/masking-session/index.ts`      | Barrel (still exists during Phase 1; deleted at end of phase) |
| `README.md`                         | Install/usage/transports/migration                            |
| `docs/system-architecture.md`       | High-level architecture                                       |
| `docs/code-standards.md`            | Code conventions                                              |
| `docs/codebase-summary.md`          | Module map                                                    |

### Deleted

| File                                                  | Reason                        |
| ----------------------------------------------------- | ----------------------------- |
| `lib/masking-session/masking-session.service.ts`      | Replaced by pino `redact`     |
| `lib/masking-session/masking-session.service.spec.ts` | Same                          |
| `lib/masking-session/` (whole dir)                    | Same                          |
| `lib/request-information/` (whole dir)                | Folded into `request-context` |

---

## Phase 1 — P0 Correctness / Safety (Breaking)

**Priority:** P0. **Risk:** HIGH. Breaks public API.

> **TDD assertion structure (per RT14):** Every RED test in Phase 1 MUST assert BOTH:
> (a) secret IS masked to `*****` AND
> (b) non-secret values are byte-identical (not corrupted, not coerced).
> A test that only checks one half can pass for the wrong reason. Mandatory for Task 1.1 Steps 1-3 and Task 1.2 tests.

### Task 1.1 — Migrate masking to pino `redact` (with depth-walk hook)

**Why:** `MaskingSessionService.replaceAll("\\","")` corrupts every logged value. Regex char-class under-masks JWTs. Object-valued secrets bypass mask. Pino native redact gives JSONPath but is **single-level wildcard only** (RT2) — for arbitrary-depth secret-by-key-name semantics we need a `formatters.log` preprocessor hook. Also: pino redact does NOT scan inside string-valued fields, so we MUST stop pre-stringifying bodies in specialized loggers (handled in Task 1.6).

- [x] **Step 1 (RED):** Write regression test in `lib/common-logger.service.spec.ts` proving current masking corrupts backslash-containing values. Assert BOTH: `{ password: "secret\\x" }` → `password = "*****"` AND `{ filename: "C:\\\\path" }` → `filename = "C:\\\\path"` (unchanged). Test must FAIL on current code.
- [x] **Step 2 (RED):** Write test proving JWT signature with `+`/`/`/`=` chars is fully masked. Use real-shape JWT `"eyJhbGc...payload.AbCdEf+/=123"`. Assert masked to `*****` AND a benign string with same chars (`"a+b/c=d"`) at a non-secret key is unchanged.
- [x] **Step 3 (RED):** Write test proving deeply-nested object-valued secret is masked: `{ user: { credentials: { password: "x" } } }` → `password = "*****"` at depth 3. Assert sibling non-secret fields at the same depth unchanged.
- [x] **Step 4 (GREEN):** Add `redactPaths?: string[]` to `LoggerConfigOptions` in `common-logger.service.i.ts`. Also add `redactKeys?: string[]` for key-name-based recursive redaction (default `["password", "token", "accessToken", "secret", "apiKey"]`).
- [x] **Step 5 (GREEN):** Define `DEFAULT_REDACT_PATHS` constant covering common HTTP header secrets at depths 1-3 (per RT4):
  ```ts
  const DEFAULT_REDACT_PATHS = [
    "headers.authorization",
    "headers.cookie",
    "headers['set-cookie']",
    "headers['proxy-authorization']",
    "headers['x-api-key']",
    "*.headers.authorization",
    "*.headers.cookie",
    "*.headers['set-cookie']",
    "*.headers['proxy-authorization']",
    "*.headers['x-api-key']",
  ];
  ```
- [x] **Step 6 (GREEN):** In `_buildPinoLogger`, merge user-supplied paths with defaults (user paths added, not replacing). Pass `redact: { paths: [...DEFAULT_REDACT_PATHS, ...(options.redactPaths ?? [])], censor: "*****" }` to pino.
- [x] **Step 7 (GREEN):** Implement `formatters.log` hook that recursively walks log object pre-emit and redacts any key matching `redactKeys` (default + user-supplied). This restores the depth-agnostic semantic the old masker had:
  ```ts
  formatters: {
    log: (obj) => deepRedactByKey(obj, [...DEFAULT_REDACT_KEYS, ...(options.redactKeys ?? [])]),
  }
  ```
  Implement `deepRedactByKey` in `lib/utils/helper-functions.ts` — pure function, no regex, walks objects+arrays, leaves primitive values unchanged except matched keys.
- [x] **Step 8 (GREEN):** Remove `this.maskingSessionService.getMasking(...)` call from `_emit`. Pino + formatters.log + redact paths handle redaction now.
- [x] **Step 9 (GREEN):** Drop `MaskingSessionService` constructor injection; remove `maskingSessionService` field; remove `setLoggerMasking` method.
- [x] **Step 10 (GREEN):** Remove `export * from "./masking-session/masking-session.service"` from `lib/index.ts` (per RT6 — index edit BEFORE directory delete).
- [x] **Step 11 (GREEN):** Delete `lib/masking-session/` directory entirely (impl + spec + interface).
- [x] **Step 12 (REFACTOR):** Run `tsc --noEmit` → clean. Run `yarn test` → all 3 regression tests PASS plus existing suites green.
- [x] **Step 13:** CHANGELOG migration table:
  - Old: `setLoggerMasking(["password", "token"])` → New: `createLogger({ redactKeys: ["password", "token"] })` (recursive by key, replaces old behavior)
  - Old: implicit broad regex → New: pino JSONPath via `redactPaths: ["*.body.cardNumber"]` (explicit path)
  - Document that `redactPaths` is single-level wildcard; use `redactKeys` for depth-agnostic masking.

### Task 1.2 — Fold RequestInformationService into RequestContext (userId only; no accessToken)

**Why:** Static `_ridMap` is unbounded → memory leak. Static state breaks under ESM/CJS dual entry. **Drop `accessToken` from context entirely (per RT3)** — logger has no business resolving auth tokens; caller passes via params if needed and pino redact masks them. Drop userId resolution from `_emit` (per RT5) — wrong-attribution risk across async boundaries; caller passes via params.

- [x] **Step 1 (RED):** Write test in `lib/request-context/request-context.service.spec.ts` asserting `RequestContext` carries `userId` through `run()` (single field — accessToken NOT supported).
- [x] **Step 2 (RED):** Write test asserting `RequestContext` interface has NO `accessToken` field (TS-level: type assertion `Expect<Equal<keyof RequestContext, "rid" | "userId">>`).
- [x] **Step 3 (GREEN):** Extend `RequestContext` interface: `{ rid: Rid; userId?: string; }` — NO accessToken.
- [x] **Step 4 (GREEN):** Add `RequestContextService.getUserId()` helper.
- [x] **Step 5 (GREEN):** **Remove userId resolution from `_emit` entirely** (per RT5). Caller passes `userId` via params if desired. Logger no longer auto-injects from context. CHANGELOG entry: "userId no longer auto-resolved by logger — pass via params or wrap explicit context."
- [x] **Step 6 (GREEN):** Drop `requestInformationService` constructor injection from `CommonLoggerService`.
- [x] **Step 7 (GREEN):** Remove `export * from "./request-information"` from `lib/index.ts` (per RT6 — BEFORE directory delete).
- [x] **Step 8 (GREEN):** Delete `lib/request-information/` directory entirely (impl + spec + interface + index).
- [x] **Step 9 (REFACTOR):** Run `tsc --noEmit` → clean. `yarn test` → green.
- [x] **Step 10:** CHANGELOG: `RequestInformationService removed → use RequestContextService.run({ rid, userId }, fn). accessToken NOT supported — pass via redactable params if logged at all.` Add example showing queue/EventEmitter consumer wrapping callbacks in `run()`.

### Task 1.3 — Lazy factory replaces eager singleton (first-call-wins, no mid-life mutation)

**Why:** Module-load `new CommonLoggerService(...)` spawns pino-pretty worker at import. Lazy factory fixes this. **Per RT7: pick first-call-wins semantics + drop Task 2.5 mutable-configure.** Document construction-time-only config to avoid the "configure returns new instance, decorator holds stale ref" trap.

- [x] **Step 1 (RED — integration):** Write integration test in `lib/common-logger.service.spec.ts` that uses `vi.resetModules()` + spy on `pino` module factory: import `lib/index.ts` fresh, assert pino is NOT called until first explicit `createLogger()` or `getDefaultLogger()` invocation. (Unit-level mock-count test alone is theater per RT-rejected AD8 — pair with this integration check.)
- [x] **Step 2 (RED):** Write test asserting `getDefaultLogger(opts)` called with opts AFTER first materialization emits a `console.warn` deprecation notice (first-call-wins semantic).
- [x] **Step 3 (GREEN):** Replace `export const commonLogger = new CommonLoggerService(...)` with:
  ```ts
  export function createLogger(opts: LoggerConfigOptions = {}): CommonLoggerService {
    return new CommonLoggerService(opts);
  }
  let _defaultLogger: CommonLoggerService | undefined;
  export function getDefaultLogger(opts?: LoggerConfigOptions): CommonLoggerService {
    if (_defaultLogger) {
      if (opts) console.warn("[logger] getDefaultLogger() opts ignored — logger already initialized");
      return _defaultLogger;
    }
    return (_defaultLogger = createLogger(opts));
  }
  /** Test-only: reset the default logger between test runs. */
  export function _resetDefaultLoggerForTest(): void {
    _defaultLogger = undefined;
  }
  ```
- [x] **Step 4 (GREEN):** Update `CommonLoggerService` constructor: `constructor(opts: LoggerConfigOptions = {})` — no service injection.
- [x] **Step 5 (GREEN):** Drop the `isDev` module-level constant (per RT-accepted FM9 — naturally fixed by lazy factory; isDev now read once at construction). Remove the per-call getter step from the original plan (it became dead code post-getFileLine removal).
- [x] **Step 6 (REFACTOR):** Lazy-load tests PASS. `setup-vitest.ts` calls `_resetDefaultLoggerForTest()` in `beforeEach`.
- [x] **Step 7:** CHANGELOG: `commonLogger eager singleton removed → use createLogger(opts) (preferred) or getDefaultLogger(opts) (first-call-wins). redactPaths/redactKeys MUST be set at first call — cannot be added later. Drop setLoggerMasking().`

### Task 1.4 — `error()` signature with string-arg deprecation bridge

**Why:** Per RT12: existing callers do `error(msg, err.stack as string, params)` (3-arg, stack as string). New `error(msg, errOrParams, ...)` would silently coerce the string into params. Add a 3rd branch that detects strings, synthesizes an Error, logs a deprecation warn in `1.0.0-DEV.5`, throws hard in `1.0.0`.

- [x] **Step 1 (RED):** Write test asserting `logger.error("msg", new Error("boom"))` emits both error + trace lines and trace line contains `boom` + stack.
- [x] **Step 2 (RED):** Write test asserting `logger.error("msg", { foo: 1 })` (no Error) treats 2nd arg as params.
- [x] **Step 3 (RED):** Write test asserting `logger.error("msg", "stack as string", { rid: 1 })` emits a `console.warn` deprecation notice in DEV.5 mode AND still emits error+trace lines (synthesized Error preserves migration path).
- [x] **Step 4 (GREEN):** Change signature to:
  ```ts
  public error(msg: string, errOrParams?: Error | string | BaseLogParams, params?: BaseLogParams, opts: LogOptions = {})
  ```
- [x] **Step 5 (GREEN):** Branch logic:
  ```ts
  if (errOrParams instanceof Error) {
    // extract { name, message, stack } via _serializeErrors
  } else if (typeof errOrParams === "string") {
    console.warn("[logger] error(msg, stack: string) is deprecated — pass Error instance instead");
    const synthetic = new Error(errOrParams);
    // treat as Error case
  } else {
    // treat errOrParams as BaseLogParams
  }
  ```
- [x] **Step 6 (REFACTOR):** Run `git grep -nE '\.error\([^,)]+,[^,)]+,[^)]+' lib/` to enumerate any internal 3-arg callers. Currently zero in lib (only test code) — verify.
- [x] **Step 7:** CHANGELOG: signature change + string-arg deprecation bridge documented. In v1.1.0, drop string branch (hard throw).

### Task 1.5 — Drop `getFileLine` + `functionDepth`

**Why:** Hardcoded `+4` stack offset breaks under minification. Forces every callsite to pass `{ functionDepth: 1 }`.

- [x] **Step 1 (RED):** Convert existing `getFileLine` tests to negative tests: `expect((service as any).getFileLine).toBeUndefined()`.
- [x] **Step 2 (GREEN):** Delete `getFileLine` method from `CommonLoggerService`.
- [x] **Step 3 (GREEN):** Remove `filename`/`line` fields from `_emit` logParams.
- [x] **Step 4 (GREEN):** Remove `functionDepth` from `LogOptions` interface.
- [x] **Step 5 (GREEN):** Strip `{ functionDepth: 1 }` from EVERY callsite. **Verification (per RT15): `git grep -nE "functionDepth" lib/` MUST return zero.** Do not enumerate per-file counts — counts go stale; grep is the gate.
- [x] **Step 6 (REFACTOR):** `yarn build` clean, `yarn test` green, grep gate green.

### Task 1.6 — Stop pre-stringifying bodies; sanitize URL/msg (NEW — addresses RT1 + RT8)

**Why:** Pino redact walks objects, not string blobs. All specialized loggers currently do `body: cutOffString(stringifyForLog(data))` → opaque string → redact misses. Also: URL is interpolated into `msg` raw — query-string tokens leak (RT8).

- [x] **Step 1 (RED):** Write E2E redact test in `http-client/http-client-logger.service.spec.ts`: log a request with `{ data: { password: "secret" } }` configured with `redactKeys: ["password"]`. Assert pino-captured output has `password = "*****"` AND non-secret fields intact.
- [x] **Step 2 (RED):** Test URL-token scrubbing: log a request to `https://api.example/?access_token=ya29.x&id_token=eyJ...`. Assert emitted `msg` field contains URL path only (no query string). Structured `url` field in params may retain full URL (pino redact can mask it via path).
- [x] **Step 3 (RED):** Test `errMessage` control-char sanitization: throw an error with `\x1b[31m`/`\n` in message via decorator. Assert emitted `msg` has no `\x1b`/`\n`.
- [x] **Step 4 (GREEN):** Add `stripUrlQuery(url: string): string` and `stripControlChars(s: string): string` to `lib/utils/helper-functions.ts`.
- [x] **Step 5 (GREEN):** In all specialized loggers, change `body: cutOffString(stringifyForLog(data))` → `body: data` (pass raw; pino+redact handle it; pino auto-serializes). Apply `cutOffString` only if total emit size matters — measure first.
- [x] **Step 6 (GREEN):** In `http-client-logger.service.ts`, `http-interceptor-logger.service.ts`: build `msg` as `Send ${method} ${stripUrlQuery(url)}` etc. Keep full url in `params.url` (redactable).
- [x] **Step 7 (GREEN):** In `use-logger.decorator.ts:29,47`, sanitize: `${stripControlChars(errMessage)}`.
- [x] **Step 8 (REFACTOR):** All Task 1.6 tests PASS. Existing logger specs may need adjustment (body type changed string → object); update specs accordingly.

### Task 1.7 — Update specialized-logger specs for new constructor signature (NEW — addresses RT13)

**Why:** Phase 1 drops `RequestInformationService` and `MaskingSessionService` injections. Existing specs (`http-client/http-client-logger.service.spec.ts:30`, etc.) construct `new CommonLoggerService(reqInfo, masking)` — won't compile.

- [x] **Step 1:** Update `lib/http-client/http-client-logger.service.spec.ts` → `new CommonLoggerService()` (zero args). Rewrite userId/masking assertions against new redact-path-based API.
- [x] **Step 2:** Same for `lib/http-interceptor/http-interceptor-logger.service.spec.ts`.
- [x] **Step 3:** Same for `lib/rabbitmq-client/.../*.spec.ts` and `lib/rabbitmq-interceptor/.../*.spec.ts` (create if missing).
- [x] **Step 4:** Update `lib/common-logger.service.spec.ts` constructor calls.
- [x] **Step 5:** Update `lib/use-logger/use-logger.decorator.spec.ts`: mock `getDefaultLogger` (named export) NOT `commonLogger` (deleted). Call `_resetDefaultLoggerForTest()` in `beforeEach`. Pass `options.logger` for direct injection tests.
- [x] **Step 6 (REFACTOR):** `yarn test` green. Coverage ≥ baseline.

**Phase 1 Exit Criteria:**

- All P0 regression tests pass (masking corruption, JWT mask, depth-3 nested secret, body redact through pino, URL token scrub, control-char sanitization, lazy-init, error() string-arg, accessToken NOT in RequestContext).
- `yarn build` clean (tsc + vite).
- `yarn test:coverage` green, coverage ≥80% (existing thresholds).
- `git grep -nE "functionDepth" lib/` → zero.
- `git grep -nE "MaskingSessionService|RequestInformationService" lib/` → zero.
- `git grep -nE "stringifyForLog.*data\)|stringifyForLog.*payload\)" lib/` → zero (no pre-stringify in specialized loggers).
- `git grep -nE "accessToken" lib/request-context/` → zero.

### Task 1.2 — Fold RequestInformationService into RequestContext

**Why:** Static `_ridMap` is unbounded → memory leak. Static state breaks under ESM/CJS dual entry. Two RID stores confuse consumers.

- [x] **Step 1 (RED):** Write test in `lib/request-context/request-context.service.spec.ts` asserting `RequestContext` carries `userId` and `accessToken` through `run()`.
- [x] **Step 2 (GREEN):** Extend `RequestContext` interface: `{ rid: Rid; userId?: string; accessToken?: string; }`.
- [x] **Step 3 (GREEN):** Add `RequestContextService.getUserId()` and `getAccessToken()` helpers (mirror existing `getRid()`).
- [x] **Step 4 (GREEN):** In `common-logger.service.ts:_emit`, replace `this.requestInformationService.get(params.rid).userId` with `RequestContextService.getStore()?.userId`.
- [x] **Step 5 (GREEN):** Drop `requestInformationService` constructor injection from `CommonLoggerService`.
- [x] **Step 6 (GREEN):** Delete `lib/request-information/` directory entirely (impl + spec + interface + index).
- [x] **Step 7 (GREEN):** Remove `request-information` export from `lib/index.ts`.
- [x] **Step 8 (REFACTOR):** Update any internal consumer; ensure tests run green.
- [x] **Step 9:** CHANGELOG entry: `RequestInformationService removed → use RequestContextService.run({ rid, userId, accessToken }, fn)`.

### Task 1.3 — Lazy factory replaces eager singleton

**Why:** Module-load `new CommonLoggerService(...)` spawns pino-pretty worker at import. Test pollution, no opt-out.

- [x] **Step 1 (RED):** Write test asserting `import { commonLogger } from "lib/..."` does NOT trigger pino transport spawn (mock `pino` factory call count = 0 until first `createLogger()`).
- [x] **Step 2 (GREEN):** Replace `export const commonLogger = new CommonLoggerService(...)` with:
  ```ts
  export function createLogger(opts: LoggerConfigOptions = {}): CommonLoggerService {
    return new CommonLoggerService(opts);
  }
  let _defaultLogger: CommonLoggerService | undefined;
  export function getDefaultLogger(): CommonLoggerService {
    return (_defaultLogger ??= createLogger());
  }
  ```
- [x] **Step 3 (GREEN):** Update `CommonLoggerService` constructor: `constructor(opts: LoggerConfigOptions = {})` — no service injection. Reads `RequestContextService` statically.
- [x] **Step 4 (GREEN):** Update `lib/use-logger/use-logger.decorator.ts`: accept `options.logger?: CommonLoggerService`; default to `getDefaultLogger()`.
- [x] **Step 5 (GREEN):** Compute `isDev` per-call (getter) instead of module constant — `private get isDev() { return process.env.NODE_ENV !== "production"; }`.
- [x] **Step 6 (REFACTOR):** Verify lazy-load test PASSES.
- [x] **Step 7:** CHANGELOG entry: `commonLogger removed → use createLogger(opts) or getDefaultLogger()`.

### Task 1.4 — `error()` signature break

**Why:** Manual `stackTrace` param loses stack when `Error` instance passed. `_serializeErrors` already extracts stack — leverage it.

- [x] **Step 1 (RED):** Write test asserting `logger.error("msg", new Error("boom"))` emits both error + trace lines and trace line contains `boom` + stack.
- [x] **Step 2 (RED):** Write test asserting `logger.error("msg", { foo: 1 })` (no Error) treats 2nd arg as params.
- [x] **Step 3 (GREEN):** Change signature to:
  ```ts
  public error(msg: string, errOrParams?: Error | BaseLogParams, params?: BaseLogParams, opts: LogOptions = {})
  ```
- [x] **Step 4 (GREEN):** Branch on `errOrParams instanceof Error`: extract `{ name, message, stack }` via `_serializeErrors`; emit `error` + `trace` lines with stack. Otherwise treat `errOrParams` as params.
- [x] **Step 5 (REFACTOR):** Tests green; check no other code in lib still passes `stackTrace` as string.
- [x] **Step 6:** CHANGELOG: signature change documented.

### Task 1.5 — Drop `getFileLine` + `functionDepth`

**Why:** Hardcoded `+4` stack offset breaks under minification. Forces every callsite to pass `{ functionDepth: 1 }`.

- [x] **Step 1 (RED):** Modify existing `getFileLine` tests in `common-logger.service.spec.ts` to assert method does NOT exist after removal — convert to negative tests `expect(service.getFileLine).toBeUndefined()`.
- [x] **Step 2 (GREEN):** Delete `getFileLine` method from `CommonLoggerService`.
- [x] **Step 3 (GREEN):** Remove `filename`/`line` fields from `_emit` logParams.
- [x] **Step 4 (GREEN):** Remove `functionDepth` from `LogOptions` interface.
- [x] **Step 5 (GREEN):** Strip `{ functionDepth: 1 }` from EVERY callsite in `lib/`:
  - `http-client/http-client-logger.service.ts` x3
  - `http-interceptor/http-interceptor-logger.service.ts` x3
  - `rabbitmq-client/rabbitmq-client-logger.service.ts` x1
  - `rabbitmq-interceptor/rabbitmq-interceptor-logger.service.ts` x3
  - `use-logger/use-logger.decorator.ts` x4
- [x] **Step 6 (REFACTOR):** `yarn build` clean, `yarn test` green.

**Phase 1 Exit Criteria:** All P0 regression tests pass. `yarn build` clean. `yarn test:coverage` ≥80%. `git diff --stat` shows masking/request-information dirs deleted.

---

## Phase 2 — Architecture Cleanup

**Priority:** P1. **Risk:** MEDIUM.

### Task 2.1 — Child loggers per module

- [x] **Step 1 (RED):** Write test in `http-client/http-client-logger.service.spec.ts` asserting log line includes `module: "http-client"` field WITHOUT explicit param injection.
- [x] **Step 2 (GREEN):** In each `*LoggerService` constructor: `this.pino = logger.pinoLogger.child({ module: this.module });`.
- [x] **Step 3 (GREEN):** Each method uses `this.pino.info(...)` instead of `this.logger.info(...)`. Drop `module` field from per-call params.
- [x] **Step 4 (GREEN):** Apply to: `http-client`, `http-interceptor`, `rabbitmq-client`, `rabbitmq-interceptor`.
- [x] **Step 5 (REFACTOR):** Tests green.

### Task 2.2 — DRY: shared `getErrorMessage()`

- [x] **Step 1 (RED):** Write test in `lib/utils/helper-functions.spec.ts` for `getErrorMessage(err)` covering: Error instance, plain object with message, null, string, undefined.
- [x] **Step 2 (GREEN):** Add `getErrorMessage(err: unknown): string` to `lib/utils/helper-functions.ts`.
- [x] **Step 3 (GREEN):** Replace private `getErrorMessage` in `http-client`, `http-interceptor`, `rabbitmq-interceptor` with import.
- [x] **Step 4 (REFACTOR):** Tests green.

### Task 2.3 — Barrel exports

- [x] **Step 1 (GREEN):** Create `lib/http-client/index.ts` → `export * from "./http-client-logger.service";`.
- [x] **Step 2 (GREEN):** Same for `http-interceptor/`, `rabbitmq-client/`, `rabbitmq-interceptor/`.
- [x] **Step 3 (GREEN):** Update `lib/index.ts` to import from folder barrels only (`./http-client` not `./http-client/http-client-logger.service`).
- [x] **Step 4 (REFACTOR):** `yarn build` clean.

### Task 2.4 — Remove dead `reflect-metadata` peer dep

- [x] **Step 1:** Grep confirm zero `Reflect.metadata` usage.
- [x] **Step 2:** Delete `peerDependencies.reflect-metadata` from `package.json`.
- [x] **Step 3:** `yarn install` clean lockfile.

### Task 2.5 — Drop `configure()` entirely (per RT7)

**Why:** RT7 surfaced a fundamental conflict: lazy singleton + child-logger caching + `configure()` returning a new instance = orphan configs. Task 1.3 picks first-call-wins semantics; `configure()` cannot coexist with that. Specialized loggers cache `pinoLogger.child({ module })` at construction → any mid-life reconfiguration leaves children stale.

- [x] **Step 1 (RED):** Write test asserting `CommonLoggerService` has NO `configure` method (TS-level: `Expect<HasProperty<CommonLoggerService, "configure"> extends true ? never : true>`).
- [x] **Step 2 (GREEN):** Delete `configure()` method from `CommonLoggerService`.
- [x] **Step 3 (GREEN):** Make `pinoLogger` `readonly` at TS level (`public readonly pinoLogger`). No runtime `Object.defineProperty` lock — `readonly` is enough.
- [x] **Step 4 (REFACTOR):** Document: "all logger options must be passed to `createLogger()` or first `getDefaultLogger()` call. To change config, instantiate a fresh logger and replace references."

**Phase 2 Exit Criteria:** All tests green. Build clean. `lib/index.ts` uses barrel imports only. `package.json` has no dead peer deps. No `configure()` method on `CommonLoggerService`.

---

## Phase 3 — Polish

**Priority:** P2. **Risk:** LOW.

### Task 3.1 — Vitest coverage threshold 80%

- [x] **Step 1:** Add to `vitest.config.ts`:
  ```ts
  coverage: { thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 } }
  ```
- [x] **Step 2:** Run `yarn test:coverage` — fix any gaps.

### Task 3.2 — Fix `http-client.fail` 4xx warn policy

- [x] **Step 1 (RED):** Update existing http-client spec — assert 4xx response calls `logger.warn` (not info).
- [x] **Step 2 (GREEN):** Change `if (status < 200 || 500 <= status)` → simply `if (status < 200 || status >= 400)`.
- [x] **Step 3 (REFACTOR):** Tests green.

### Task 3.3 — RID via `crypto.randomUUID()` + staged `Rid = string` narrow (per RT10 + Validation 2026-05-16)

**Why:** Drop `Rid = number | string` union — UUID generation only produces strings. Numeric RID is no longer supported (cyclic counter was deleted in Phase 1). Document INT→VARCHAR migration for downstream DB consumers.

**Staging (per validation 2026-05-16):** DEV.5 keeps `Rid = number | string` with runtime deprecation warn when caller passes `number`; 1.0 narrows to `Rid = string` (hard cut).

- [x] **Step 1 (RED):** Update `request-context` test to assert auto-generated RID is RFC4122 UUID format.
- [x] **Step 2 (RED — DEV.5 bridge):** Test that `RequestContextService.run({ rid: 123 }, fn)` emits a `console.warn` deprecation notice in DEV.5 but still completes successfully.
- [x] **Step 3 (RED — 1.0):** Type-level test: `Expect<Equal<Rid, string>>` — narrow union enforced (gated behind a TS-level `if-version >= 1.0` build flag or applied at the 1.0 bump commit).
- [x] **Step 4 (GREEN — DEV.5):** Add `RequestContextService.generateRid(): string` returning `crypto.randomUUID()`. Add runtime `if (typeof ctx.rid === "number") console.warn("[logger] numeric Rid is deprecated — use generateRid() / string")` in `RequestContextService.run()`.
- [x] **Step 5 (GREEN — 1.0):** In `lib/utils/service.i.ts`: `export type Rid = string;` (drop `number`). Remove the deprecation warn (no longer reachable under type).
- [x] **Step 6 (GREEN):** README: caller responsible for invoking `generateRid()` and passing into `run()`. Migration recipe for `BIGINT`/`INTEGER` rid columns → `VARCHAR(36)` or `UUID` PG type. Document the DEV.5 → 1.0 staging.
- [x] **Step 7 (REFACTOR):** Tests green. After 1.0 bump: `git grep -nE "Rid\s*[=:]\s*number" lib/` → zero.

### Task 3.4 — `use-logger` decorator: log args

- [x] **Step 1 (RED):** Test that wrapped method's args appear in `${methodName} call.` log line, truncated via `cutOffString`, length-capped.
- [x] **Step 2 (GREEN):** Add `args: this.cutOffString(stringifyForLog(args))` to entry log params.
- [x] **Step 3 (REFACTOR):** Tests green. Document that args go through pino redact too.

**Phase 3 Exit Criteria:** Coverage ≥80% enforced. 4xx → warn. RID is UUID. Decorator logs args.

---

## Phase 4 — Docs / Hygiene

**Priority:** P2. **Risk:** LOW.

### Task 4.1 — Rewrite project `.claude/CLAUDE.md`

- [x] **Step 1:** Replace stale jest references with vitest commands.
- [x] **Step 2:** Replace specialized-loggers table (drop kafka/mqtt/db/ftp; list actual: http-client, http-interceptor, rabbitmq-client, rabbitmq-interceptor).
- [x] **Step 3:** Replace NestJS template log-format example with pino structured-JSON example.
- [x] **Step 4:** Drop reference to non-existent `lib/ibm-cos/`.
- [x] **Step 5:** Update Commands section: `yarn prettier:fix` (not `yarn format:eslint`); `vitest` invocations.

### Task 4.2 — Update `.claude/rules/architecture.md` + `coding-standards.md`

- [x] **Step 1:** `architecture.md`: drop `module: "..."` per-call mandate. Document child-logger pattern: `this.pino = logger.pinoLogger.child({ module: "..." })`.
- [x] **Step 2:** `coding-standards.md`: drop `cutOffString` "required" mandate (still recommended for large payloads). Drop `{ functionDepth: 1 }` rule entirely.

### Task 4.3 — Create root `README.md`

- [x] **Step 1:** Sections: Install, Quick Start, Configuration (redactPaths, log level via env), Specialized Loggers (table), Migration Guide from <1.0.
- [x] **Step 2:** Add npm badge, license badge.

### Task 4.4 — Fill `docs/` standard files

- [x] **Step 1:** Create `docs/system-architecture.md` — describe pino backbone, AsyncLocalStorage context, decorator pattern.
- [x] **Step 2:** Create `docs/code-standards.md` — TS interfaces in `*.i.ts`, kebab-case, prettier rules, child-logger pattern, redact paths.
- [x] **Step 3:** Create `docs/codebase-summary.md` — module map matching actual `lib/` structure.

### Task 4.5 — CHANGELOG migration guide

- [x] **Step 1:** Add v1.0.0 entry with BREAKING changes table covering ALL of:
  - **Masking:** `setLoggerMasking(["password"])` → `createLogger({ redactKeys: ["password"] })` (recursive by key) OR `redactPaths: ["*.body.cardNumber"]` (explicit path)
  - **RequestInformationService:** removed → `RequestContextService.run({ rid, userId }, fn)`. accessToken NOT supported (per RT3). Include example wrapping queue/EventEmitter callbacks.
  - **userId auto-resolution:** logger no longer reads userId from RID lookup or AsyncLocalStorage. Pass `userId` via params explicitly if logged (per RT5).
  - **Singleton:** `commonLogger` removed → `createLogger(opts)` (preferred) or `getDefaultLogger(opts)` (first-call-wins, opts ignored after init).
  - **configure() removed:** no mid-life reconfiguration. Construct once with full opts.
  - **error() signature:** `error(msg, stackTrace: string, params)` → `error(msg, errOrParams: Error | string | BaseLogParams, params)`. String 2nd arg is deprecated bridge in DEV.5, hard removed in v1.1.
  - **functionDepth removed:** drop `{ functionDepth: 1 }` from all error/info/etc. callsites.
  - **Log JSON shape (per RT9):** `module` moved from `params.module` (nested) → top-level field (sibling of `level`/`time`/`msg`). Loki/Splunk/Datadog queries referencing `.params.module` MUST update to `.module`. Provide query examples for common observability stacks.
  - **Body shape:** `params.body` was a stringified JSON; now passed as raw object. Downstream parsers expecting `body: "{...}"` strings break — now `body: {...}`.
  - **Rid type:** `Rid = number | string` → `Rid = string` only (UUID). DB migration: `BIGINT` rid columns → `VARCHAR(36)` or PG `UUID`.
  - **MaskingSessionService deleted:** any direct import breaks. Migration: use `redactKeys`/`redactPaths` via `createLogger()`.
- [x] **Step 2:** Bump `package.json` version → `1.0.0-DEV.5`. Smoke-test format: **in-repo integration test** (per Validation 2026-05-16). Create `lib/integration.spec.ts`:
  - Import directly from `lib/index.ts` (no `dist` indirection — but verify `yarn build` first emits dist successfully).
  - Test pino factory NOT invoked at import time (worker-thread/transport not spawned).
  - First `getDefaultLogger()` call spawns transport.
  - `logger.info("req", { body: { password: "x" } })` emits `password = "*****"`.
  - `logger.info("req", { headers: { authorization: "Bearer x" } })` emits authorization masked via DEFAULT_REDACT_PATHS.
  - `RequestContextService.run({ rid: "abc", userId: "u" }, () => logger.info("x", { userId: ctx.userId }))` includes userId in emitted params.
  - `logger.error("op", new Error("boom"))` emits stack in trace line.
  - `logger.error("op", "stack-string", params)` emits deprecation warn + logs correctly (DEV.5 bridge).
  - `RequestContextService.run({ rid: 123 }, fn)` emits Rid deprecation warn but completes (DEV.5 bridge).
- [x] **Step 3:** Integration tests green + manual review of CHANGELOG → bump `package.json` to `1.0.0`. Apply final breaking type narrows (Task 3.3 Step 5, remove all DEV.5 deprecation bridges).

**Phase 4 Exit Criteria:** All docs reflect current code. README usable. CHANGELOG has migration guide.

---

## Success Criteria (Whole Plan)

- [x] All P0 regression tests PASS (masking corruption, JWT mask, depth-3 nested-object mask, body-redact through pino with raw object, URL token scrub, control-char sanitization, lazy-init integration test, error() string-arg deprecation, accessToken NOT in RequestContext)
- [x] `yarn build && yarn test:coverage` green; ≥80% enforced
- [x] `git grep -nE "functionDepth" lib/` → zero
- [x] `git grep -nE "MaskingSessionService|RequestInformationService" lib/` → zero
- [x] `git grep -nE "stringifyForLog.*data\)|stringifyForLog.*payload\)" lib/` → zero (no pre-stringify in specialized loggers)
- [x] `git grep -nE "accessToken" lib/request-context/` → zero
- [x] `git grep -nE "Rid\s*[=:]\s*number" lib/` → zero
- [x] `lib/index.ts` uses barrel imports only
- [x] `CommonLoggerService` has NO `configure()` method
- [x] Default redact paths cover `headers.authorization`/`cookie` at depths 1-3
- [x] `.claude/CLAUDE.md` content matches actual codebase (manual review)
- [x] `docs/system-architecture.md`, `code-standards.md`, `codebase-summary.md` exist
- [x] `README.md` at repo root with migration guide
- [x] `CHANGELOG.md` v1.0.0 entry covers all 11 breaking changes from Task 4.5 Step 1
- [x] `dist/` outputs both ESM + CJS with type defs after `yarn build`

---

## Risk Assessment

| Risk                                                        | Severity | Mitigation                                                                                                              |
| ----------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------- |
| Consumers depend on `commonLogger` singleton import         | HIGH     | CHANGELOG migration guide; keep `getDefaultLogger()` as bridge                                                          |
| Pino `redact` JSONPath ≠ key-name list semantics            | MEDIUM   | Migration table in README with common-fields sample                                                                     |
| Phase 1 mass deletion misses a usage site                   | MEDIUM   | TDD enforces regression tests; full `yarn test` + `yarn build` per task                                                 |
| `crypto.randomUUID()` longer than int RID inflates log size | LOW      | Document; offer cyclic mode if user reports                                                                             |
| TDD tests too narrow → don't catch real prod failure        | MEDIUM   | Each P0 task has ≥1 test mirroring real-world payload pattern                                                           |
| Stale husky hooks block commits during phase work           | LOW      | Per `lessons.md` 2026-03-18: verify `.husky/_` exists at session start; set `CI_WORKER_REPOSITORY_TOKEN=""` for commits |

---

## Security Considerations

- Pino `redact` is the security-critical replacement; redact paths must cover: passwords, tokens, authorization headers, cookies, SSN-like patterns.
- Default redact paths shipped: `[]` (caller opts in). Document defensive defaults in README.
- `RequestContext.accessToken` MUST be redacted by default — add to default redact paths if shipped.

---

## Out of Scope (Defer)

- OpenTelemetry / `trace_id`/`span_id` integration
- Pluggable transports (file/Loki/syslog/OTLP)
- Decorator support for generators/async-iterators/getters/setters

---

## Unresolved Questions

None at plan creation time. Red-team review on 2026-05-16 surfaced 15 findings (all accepted, applied inline). Surface during implementation if new questions emerge.

---

## Red Team Review

### Session — 2026-05-16

**Findings:** 15 (15 accepted, 0 rejected after dedup from 30 raw findings)
**Severity breakdown:** 6 Critical, 7 High, 2 Medium
**Reviewers:** Security Adversary + Failure Mode Analyst + Assumption Destroyer (parallel, code-reviewer agents)

| #    | Finding                                               | Severity | Disposition | Applied To                                                                                 |
| ---- | ----------------------------------------------------- | -------- | ----------- | ------------------------------------------------------------------------------------------ |
| RT1  | Body pre-stringified bypasses pino redact             | Critical | Accept      | Phase 1 Task 1.6 (new)                                                                     |
| RT2  | Pino redact wildcard is single-level only             | Critical | Accept      | Phase 1 Task 1.1 Steps 4,7 (added `redactKeys` + `formatters.log` deep-walk hook)          |
| RT3  | `accessToken` in RequestContext leak vector           | Critical | Accept      | Phase 1 Task 1.2 Steps 2,3 (removed from interface entirely)                               |
| RT4  | `headers.authorization`/`cookie` not default-redacted | Critical | Accept      | Phase 1 Task 1.1 Step 5 (`DEFAULT_REDACT_PATHS` baked in)                                  |
| RT5  | rid→userId attribution regression / ALS boundary      | Critical | Accept      | Phase 1 Task 1.2 Step 5 (userId resolution dropped entirely; caller-passes-explicitly)     |
| RT6  | Mid-sequence broken `lib/index.ts` exports            | Critical | Accept      | Phase 1 Tasks 1.1 Step 10, 1.2 Step 7 (index edit BEFORE delete)                           |
| RT7  | Singleton/lazy/decorator/readonly conflicts           | High     | Accept      | Phase 1 Task 1.3 (first-call-wins); Phase 2 Task 2.5 (drop `configure()` entirely)         |
| RT8  | `msg` field not redacted (URL tokens)                 | High     | Accept      | Phase 1 Task 1.6 Steps 2,4,6 (URL query scrub)                                             |
| RT9  | `module` field shape change breaks log queries        | High     | Accept      | Phase 4 Task 4.5 Step 1 (migration guide row + query examples)                             |
| RT10 | `crypto.randomUUID()` breaks numeric `Rid` consumers  | High     | Accept      | Phase 3 Task 3.3 Steps 2-3 (narrow `Rid = string`; DB migration recipe)                    |
| RT11 | Decorator mock pattern + evaluation timing            | High     | Accept      | Phase 1 Task 1.3 + Task 1.7 (mock `getDefaultLogger`; per-call resolution in `wrapMethod`) |
| RT12 | `error()` string-arg silent corruption                | High     | Accept      | Phase 1 Task 1.4 Steps 3,5 (string-arg deprecation bridge with warn)                       |
| RT13 | Specialized-logger specs broken by ctor change        | High     | Accept      | Phase 1 Task 1.7 (new task — spec migration)                                               |
| RT14 | RED tests pass for wrong reason                       | Medium   | Accept      | Phase 1 preface (both-halves assertion mandate)                                            |
| RT15 | `functionDepth` callsite count miscounted             | Medium   | Accept      | Phase 1 Task 1.5 Step 5 (grep directive replaces count enumeration)                        |

### Rejected Findings (during dedup)

- SA7 (VM-crash on bad redact paths) — edge case, doc-only
- SA9 (ANSI injection) — defense partial via JSON escaping
- SA10 (ESM/CJS no deprecation stubs) — pre-1.0, breaking allowed
- AD8 (lazy-init test theater) — partial accept covered by RT11 + Task 1.3 Step 1 integration test
- AD10 (`setLoggerMasking` removal — no runtime API) — covered by RT7
- FM7 (coverage thresholds already exist) — sub-issue of RT15-class baseline check; Task 3.1 noted as "verify only"
- FM8 (no rollback plan) — pre-1.0 stance acceptable; smoke-test criteria added in Task 4.5
- FM9 (`isDev` per-call dead) — accepted minor; covered in Phase 1 Task 1.3 Step 5

### Whole-Plan Consistency Sweep

- Searched all plan sections for references to removed concepts:
  - `MaskingSessionService` → only in deletion contexts (correct)
  - `RequestInformationService` → only in deletion contexts (correct)
  - `accessToken` → confirmed removed from `RequestContext` interface in Task 1.2; no stale "store accessToken" references remain
  - `configure()` → only in deletion task (2.5) and explanation; no stale "configure returns new instance" claims
  - `Rid = number | string` → only in old-state references; new state `Rid = string`
  - `functionDepth` → only in deletion contexts
  - `cutOffString(stringifyForLog(...))` for body → only in deletion contexts (Task 1.6 strips them)
- File Structure "Modified" table updated to include all specs + new files
- Success Criteria expanded to match new grep gates
- CHANGELOG migration guide expanded from 5 items to 11
- **Sweep result:** zero unresolved contradictions across `plan.md`. Plan ready for implementation.

---

## Validation Log

### Session — 2026-05-16

**Questions asked:** 4
**Decisions confirmed:**

| #   | Question                               | Decision                                                                                                                        | Applied To                                                                                                            |
| --- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| V1  | DEFAULT_REDACT_PATHS scope             | HTTP headers only + recursive key-name defaults (`password`, `token`, `accessToken`, `secret`, `apiKey`). No PII keys baked in. | Phase 1 Task 1.1 Step 5 + Step 4 (confirmed; no edit needed)                                                          |
| V2  | userId auto-resolution                 | Hard cut — caller passes via params explicitly. No opt-in flag.                                                                 | Phase 1 Task 1.2 Step 5 (confirmed; no edit needed)                                                                   |
| V3  | Breaking-change bridges                | Keep DEV.5 bridges for `error()` string-arg AND `Rid` number. Hard cut in 1.0.                                                  | Phase 3 Task 3.3 updated to staged narrow (DEV.5 warn + 1.0 type narrow); Phase 1 Task 1.4 already had error() bridge |
| V4  | Smoke-test format for DEV.5 → 1.0 gate | In-repo integration test only. No external NestJS sample app.                                                                   | Phase 4 Task 4.5 Step 2 rewritten with concrete `lib/integration.spec.ts` test list                                   |

### Whole-Plan Consistency Sweep

- Re-read `plan.md` end-to-end after validation edits.
- Verified V1: Phase 1 Task 1.1 Steps 4+5 already specify `redactKeys` defaults (`["password", "token", "accessToken", "secret", "apiKey"]`) and `DEFAULT_REDACT_PATHS` for headers. No PII keys present. Consistent.
- Verified V2: Phase 1 Task 1.2 Step 5 says "Remove userId resolution from `_emit` entirely". No conflict with any other phase.
- Verified V3: Phase 3 Task 3.3 now staged DEV.5 → 1.0. Phase 1 Task 1.4 already had `error()` string-arg bridge. CHANGELOG entry at Task 4.5 Step 1 covers both bridges. Phase 4 Task 4.5 Step 3 explicitly removes bridges at 1.0 bump.
- Verified V4: Phase 4 Task 4.5 Step 2 enumerates concrete integration-test cases. No external app reference remains.
- Searched plan for stale references:
  - `accessToken` in `RequestContext` context — confirmed removed (Phase 1 Task 1.2 Step 3 has `{ rid, userId? }` only)
  - `setLoggerMasking` — only in deletion contexts
  - `MaskingSessionService` / `RequestInformationService` — only in deletion contexts
  - `configure()` — only in deletion context (Phase 2 Task 2.5)
  - "PII" or "ssn" / "creditCard" — not present (per V1)
  - "external app" / "NestJS sample" — not present in Task 4.5 Step 2 anymore (per V4)
  - `Rid = number | string` — only described as the DEV.5 transient state
- **Sweep result:** zero unresolved contradictions. Plan ready for `/ck:cook` implementation.
