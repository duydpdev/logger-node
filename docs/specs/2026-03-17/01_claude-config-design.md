# Design: `.claude` Config for Logger Library

**Date:** 2026-03-17
**Project:** `duydpdev/logger` — TypeScript logger library for server applications

---

## Overview

Set up a `.claude/` configuration directory for the logger library, following the same pattern as the haibazo `fe-web-app` reference. The config includes permissions, architectural rules, user-invocable scaffold skills, and a logger-reviewer agent.

---

## File Structure

```
.claude/
├── settings.json
├── rules/
│   ├── architecture.md
│   └── coding-standards.md
├── skills/
│   ├── create-client-logger/
│   │   └── SKILL.md
│   └── create-interceptor-logger/
│       └── SKILL.md
└── agents/
    └── logger-reviewer.md
```

Root `CLAUDE.md` is updated to add two `@` import references pointing at the rule files.

---

## Components

### `settings.json`

Grants automatic permission for the three command families used in daily development:

```json
{
  "permissions": {
    "allow": ["Bash(yarn *)", "Bash(npx jest *)", "Bash(git *)"]
  }
}
```

---

### `rules/architecture.md`

**Globs:** `lib/**/*.ts`

Enforces the two logger archetypes and structural rules.

**Client Logger** (`*-client`):

- Constructor: `constructor(public logger: CommonLoggerService)`
- The canonical pattern (http-client, ftp-client) uses `request()`, `success()`, `fail()`. Note that existing loggers like `db-client` (which uses `requestQuery`/`successQuery`) and `mqtt-client`/`kafka-client` (which use `publish`) pre-date this convention and are intentional variants. New client loggers should follow the `request/success/fail` naming unless the protocol requires otherwise.
- Used for outbound calls; `success`/`fail` compute `` processingTime = `${endTime - startTime}ms` ``
- Module name in params must match the directory name (e.g. `"http-client"`, `"ftp-client"`)

**Interceptor Logger** (`*-interceptor`):

- Constructor: `constructor(public logger: CommonLoggerService)`
- Methods: `request()` (enter), `response()` (exit), `fail()`
- Used for inbound calls; message wording should reflect enter/exit semantics appropriate to the protocol (e.g. "Receive enter", "Receive exit"). Exact wording may vary by protocol.
- Module name in params must match the directory name (e.g. `"kafka-interceptor"`)

**Structural rules:**

- Every specialized logger wraps `CommonLoggerService` — no direct `console` usage
- Every new logger file must have a corresponding `export *` in `lib/index.ts`
- Log output format (produced by `CommonLoggerService._log`):
  ```
  {timestamp}    [{level}] [{module}][{rid}][{sid}] {message}    {JSON.stringify(logParams)}
  ```
  where `logParams` includes `messageLevel`, `filename`, `line`, `params` (masked), and `userId`.

---

### `rules/coding-standards.md`

**Globs:** `lib/**/*.ts`

Covers TypeScript and formatting conventions:

- Interface files named `*.i.ts`, co-located with their implementation
- Formatting: double quotes, 140-char line width, trailing commas, LF endings (Prettier-enforced)
- `cutOffString()` is required when calling `JSON.stringify()` on any value passed as a logger param (responses, bodies, payloads, queries — anything that could be large)
- `{ functionDepth: 1 }` is required on logger calls made **directly from a public method body**. If the logger call is made from inside a private helper method, the depth must be adjusted accordingly.
- Import order: external packages → relative internal → type-only imports last
- No bare `console.log` / `console.error` in service files — use `this.logger.*` methods

---

### `skills/create-client-logger/SKILL.md`

**Invoked as:** `/create-client-logger [name]`
**Arguments:** `name` — protocol/transport name in kebab-case (e.g. `smtp-client`, `grpc-client`)

Steps:

1. Create directory `lib/{name}/`
2. Create `lib/{name}/{name}-logger.service.ts` with:
   - Class `{PascalName}LoggerService`
   - Constructor taking `public logger: CommonLoggerService`
   - `request(reqParams, sid, ...)` — logs outbound call with `logger.info`
   - `success(reqParams, sid, startTime, endTime, ..., response)` — computes `` processingTime = `${endTime - startTime}ms` ``, logs with `logger.info`
   - `fail(reqParams, sid, startTime, endTime, ..., err)` — computes `processingTime`, logs with `logger.warn`
   - All `JSON.stringify(...)` on params wrapped in `this.logger.cutOffString()`
   - All logger calls include `{ functionDepth: 1 }`
3. Append `export * from "./{name}/{name}-logger.service";` to `lib/index.ts`
4. Run `yarn build:tsc` to verify no type errors
5. Call `logger-reviewer` agent to verify the implementation

---

### `skills/create-interceptor-logger/SKILL.md`

**Invoked as:** `/create-interceptor-logger [name]`
**Arguments:** `name` — interceptor name in kebab-case (e.g. `grpc-interceptor`, `amqp-interceptor`)

Steps:

1. Create directory `lib/{name}/`
2. Create `lib/{name}/{name}-logger.service.ts` with:
   - Class `{PascalName}LoggerService`
   - Constructor taking `public logger: CommonLoggerService`
   - `request(rid, ...)` — logs enter event with `logger.info`
   - `response(rid, startTime, endTime, ...)` — computes `` processingTime = `${endTime - startTime}ms` ``, logs exit event with `logger.info`
   - `fail(rid, startTime, endTime, ..., err)` — computes `processingTime`, logs exit error with `logger.warn`
   - All `JSON.stringify(...)` on params wrapped in `this.logger.cutOffString()`
   - All logger calls include `{ functionDepth: 1 }`
3. Append `export * from "./{name}/{name}-logger.service";` to `lib/index.ts`
4. Run `yarn build:tsc` to verify no type errors
5. Call `logger-reviewer` agent to verify the implementation

---

### `agents/logger-reviewer.md`

**Invoked by:** the `create-client-logger` and `create-interceptor-logger` skills (step 5), or explicitly by the user.

Review checklist:

1. `module` field value matches the directory name exactly
2. `cutOffString()` wraps every `JSON.stringify()` call used in logger params
3. `{ functionDepth: 1 }` is present on all logger calls made directly from public methods
4. `processingTime` is computed as `` `${endTime - startTime}ms` `` and included in `success`/`response`/`fail` params
5. `fail` methods use `logger.warn`, not `logger.info` or `logger.error`
6. Export line added to `lib/index.ts`
7. No `console.*` calls in the service file

---

## CLAUDE.md Updates

Append to root `CLAUDE.md` under a new `## Detailed Rules` section:

```markdown
## Detailed Rules

@.claude/rules/architecture.md
@.claude/rules/coding-standards.md
```

---

## Out of Scope

- No changes to existing logger implementations
- No new test files (no test infrastructure exists yet)
- No interface (`*.i.ts`) files for specialized loggers (existing loggers don't have them)
- `ibm-cos` directory is missing from `lib/` (only a dangling export in `index.ts`); not addressed here
