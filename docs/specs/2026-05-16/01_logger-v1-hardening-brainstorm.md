# Logger v1.0 Hardening — Brainstorm Spec

> Status: APPROVED (2026-05-16). Handoff: `/ck:plan --tdd`.
> Goal: Production-ready 1.0. Breaking changes OK (currently `1.0.0-DEV.4`).

---

## Problem Statement

`@duydpdev/logger` (pre-1.0) ships correctness, safety, and architectural issues that block stable release. Audit identified 34 issues across P0/P1/P2 tiers. This spec captures the agreed v1.0 hardening scope.

### Current Stack (verified)

- TypeScript lib, pino 10.3.1 + pino-pretty 13.1.3, vite build, vitest 4
- Modules: `common-logger`, `http-client/interceptor`, `rabbitmq-client/interceptor`, `request-information` (static cyclic RID), `request-context` (AsyncLocalStorage), `masking-session`, `use-logger` decorator, `utils`
- Node `>=20.10.0`, yarn 4.10.3

---

## P0 Issues (Correctness / Safety)

### M1 — `MaskingSessionService.replaceAll("\\", "")` corrupts data

`lib/masking-session/masking-session.service.ts:18,21` strips every backslash from every value during JSON masking. Silent data corruption affecting ALL logged params when ANY masking key is set. Severity: HIGH.

### M2 — Regex char-class under-masks tokens

`[A-Za-z0-9-_.]*` misses `+`, `/`, `=` (base64url JWT signature), spaces, quotes. Real tokens leak past the mask.

### M3 — Object-valued secrets bypass masking

`if (foundKey && typeof value !== "object")` → nested secret objects pass through unmasked.

### M4 — Hardcoded `"body"` exclusion

`setMasking` strips `"body"` from masking keys. Bodies often hold the real secrets. Counterintuitive default.

### R1 — `RequestInformationService` memory leak

Static `_ridMap` grows unbounded. No TTL, no auto-cleanup. Process restart only.

### R2 — Static singleton ESM/CJS double-load

`static _ridMap` shared per-process. Dual-entry `dist/index.cjs` + `dist/index.js` can produce two instances with divergent state.

### S1 — Module-load singleton spawns pino-pretty worker

`export const commonLogger = new ...` at line 156 of `common-logger.service.ts` instantiates pino transport on import. Test pollution, no opt-out, can't configure before first log.

### S2 — `isDev` cached at import

`process.env.NODE_ENV` read once at module load. Mutations in test setup, vitest workers, dev hot-reload are missed.

### E1 — `error()` signature loses Error stack

`error(msg, stackTrace?, params?)` — manual stack string. Passing `Error` as `params` keeps message but discards stack despite `_serializeErrors` already supporting `Error → { message, name, stack }`.

### F1 — `getFileLine()` fragile stack offset

`splitCount = functionDepth + 4` baked offset breaks under minification, async transforms, transpilation. Forces every callsite to leak `{functionDepth: 1}` API.

---

## P1 Issues (Architecture)

### A1 — Two RID stores coexist

`RequestInformationService` (static) duplicates `RequestContextService` (AsyncLocalStorage). Two truths.

### A2 — Masking reinvented

Pino provides built-in `redact: { paths, censor, remove }`. Battle-tested JSONPath-based redaction.

### A3 — No child-logger usage

`module` field manually injected into every per-call params object. Pino native `child({ module })` skipped.

### A4 — `pinoLogger` public + reassignable

`configure()` mutates instance. Code holding old reference uses old config.

---

## P2 Issues (DRY / Polish)

| #   | Issue                                             | File                                                                           |
| --- | ------------------------------------------------- | ------------------------------------------------------------------------------ |
| D1  | `getErrorMessage()` duplicated x3                 | `http-client`, `http-interceptor`, `rabbitmq-interceptor`                      |
| D2  | No barrel `index.ts` in 4 module dirs             | `http-client/`, `http-interceptor/`, `rabbitmq-*/`                             |
| D3  | Dead `reflect-metadata` peer dep                  | `package.json`                                                                 |
| D4  | `MaskingSessionService.isObject` dead OR branch   | `instanceof Object` covers arrays                                              |
| D5  | Cyclic RID wraps to 1 not 0 — undocumented        | `request-information.service.ts:16-19`                                         |
| D6  | `http-client.fail` 4xx → info, 5xx → warn — wrong | `http-client-logger.service.ts:127`                                            |
| D7  | No vitest coverage threshold enforced             | `vitest.config.ts`                                                             |
| D8  | No `README.md` at repo root                       | —                                                                              |
| D9  | `docs/` missing standard files                    | `system-architecture.md`, `code-standards.md`, `codebase-summary.md`           |
| D10 | Project `.claude/CLAUDE.md` stale                 | Refers `jest`, `ftp/db/kafka/mqtt-client` (none exist), NestJS template format |

---

## Final Design (4 Phases)

### Phase 1 — P0 Correctness/Safety (Breaking)

1. **Masking → pino `redact`**
   - Delete `MaskingSessionService` and its spec
   - `LoggerConfigOptions.redactPaths: string[]` → pino `redact: { paths, censor: "*****" }`
   - Migration table: old key-names → JSONPath (`password` → `*.password`, `headers.authorization`)
   - Fixes M1, M2, M3, M4

2. **Fold `RequestInformationService` into `RequestContext`**

   ```ts
   interface RequestContext {
     rid: Rid;
     userId?: string;
     accessToken?: string;
   }
   ```

   - Delete `lib/request-information/` entirely
   - `commonLogger` resolves userId via `RequestContextService.getStore()?.userId`
   - Fixes R1, R2, A1

3. **Lazy factory replaces eager singleton**
   - `export function createLogger(opts?: LoggerConfigOptions): CommonLoggerService`
   - No module-load pino instantiation
   - `use-logger.decorator` accepts injected logger param; default = lazy singleton via getter
   - Fixes S1, S2

4. **`error()` signature break**
   - `error(msg: string, errOrParams?: Error | BaseLogParams, params?: BaseLogParams, opts?: LogOptions)`
   - 2nd arg `instanceof Error` → auto-extract via `_serializeErrors`; emit trace line with stack auto-captured
   - Fixes E1

5. **Drop `getFileLine` + `functionDepth`**
   - Remove from `CommonLoggerService` and all callsites in `http-*`, `rabbitmq-*`, `use-logger`
   - Fixes F1

### Phase 2 — Architecture Cleanup

6. **Child loggers per module**
   - Each `*LoggerService` constructor: `this.pino = logger.pinoLogger.child({ module: "http-client" })`
   - Drop `module` field from per-call params
   - Reduces stringify cost
   - Fixes A3

7. **DRY**: extract `getErrorMessage()` to `utils/helper-functions.ts`. Fixes D1

8. **Barrel exports** in `http-client/`, `http-interceptor/`, `rabbitmq-client/`, `rabbitmq-interceptor/`. Main `index.ts` imports `./folder` only. Fixes D2

9. **Remove `reflect-metadata` peer dep**. Fixes D3

10. **`pinoLogger` → private + readonly**; `configure()` returns new instance. Fixes A4

11. **`isDev`** → per-call getter, not module constant (already partly addressed via redact migration)

### Phase 3 — Polish

12. `vitest.config.ts` coverage thresholds 80% (statements/branches/functions/lines). Fixes D7

13. `http-client.fail`: any non-2xx → `warn`. Fixes D6

14. `RID` → `crypto.randomUUID()`. Drop cyclic counter (AsyncLocalStorage makes uniqueness trivial). Fixes D5

15. `use-logger` decorator: log truncated/redacted args; handle inherited prototype chain

16. Delete `MaskingSessionService.isObject` dead code (moot — entire class deleted in Phase 1). Fixes D4

### Phase 4 — Docs / Hygiene

17. Rewrite project `.claude/CLAUDE.md` — actual modules, vitest cmds, pino structured output. Fixes D10

18. Create root `README.md` — install/usage/transports/env/migration. Fixes D8

19. Create `docs/system-architecture.md`, `code-standards.md`, `codebase-summary.md`. Fixes D9

20. Update `.claude/rules/architecture.md` + `coding-standards.md` — drop `cutOffString` + `functionDepth: 1` mandates; document child-logger pattern

---

## Out of Scope (Defer to v1.1+)

- OpenTelemetry / `trace_id`/`span_id` integration
- Pluggable transports (file/Loki/syslog/OTLP)
- Decorator support for generators / async-iterators / getters/setters

---

## Risks

| Risk                                         | Mitigation                                                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| Phase 1 breaks every consumer                | CHANGELOG migration guide. Bump to `1.0.0-DEV.5` then `1.0.0` after smoke tests |
| Pino `redact` JSONPath != key-name list      | Migration table in README; deep-paths sample for common fields                  |
| Child loggers lose dynamic `module` override | Document; existing pattern was rigid anyway                                     |
| `crypto.randomUUID()` longer than cyclic int | Document log size increase; offer cyclic mode as opt-in if needed               |
| Test files reference deleted classes         | Phase 1 deletes specs alongside impl                                            |

---

## Success Criteria

- [ ] All P0 bugs covered by regression tests (data-corruption case, memory-leak case, masking-bypass case, ESM/CJS double-load case)
- [ ] `yarn build && yarn test:coverage` green; ≥80% coverage enforced via vitest config
- [ ] Zero `process.env.NODE_ENV` module-load reads
- [ ] Zero static singletons mutating across instances
- [ ] Migration guide in CHANGELOG + README
- [ ] `lib/index.ts` exports only via barrels
- [ ] Project `.claude/CLAUDE.md` matches actual codebase
- [ ] `dist/` outputs both ESM + CJS with type defs

---

## Next Steps

1. Handoff to `/ck:plan --tdd` with this spec as input
2. Plan output → `docs/plans/2026-05-16/` with `plan.md`, `task.md`, `phase-01..04-*.md`
3. Phase-by-phase TDD: write regression tests first, then refactor
4. User review + manual commit per phase (no auto-commit per `lessons.md` 2026-03-18)

---

## Unresolved Questions

None — all decisions captured via `AskUserQuestion` rounds 1+2 on 2026-05-16.
