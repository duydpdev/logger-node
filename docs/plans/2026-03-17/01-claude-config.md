# `.claude` Config Setup Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a `.claude/` config directory with permissions, architecture rules, coding-standards rules, two scaffold skills, and a logger-reviewer agent for the TypeScript logger library.

**Architecture:** All files live under `.claude/` (settings.json, rules/, skills/, agents/). Root `CLAUDE.md` is updated with `@` references to the two rule files. The two skills scaffold new loggers and automatically invoke the reviewer agent.

**Tech Stack:** Claude Code config format (JSON + Markdown with YAML front matter)

**Spec:** `docs/superpowers/specs/2026-03-17-claude-config-design.md`

> **Note:** This project has no git repository. Skip any commit steps.

---

## File Map

| Action | Path                                                | Purpose                                                            |
| ------ | --------------------------------------------------- | ------------------------------------------------------------------ |
| Create | `.claude/settings.json`                             | Allow `yarn *`, `npx jest *`, `git *`                              |
| Create | `.claude/rules/architecture.md`                     | Logger archetypes, module naming, log format, index.ts export rule |
| Create | `.claude/rules/coding-standards.md`                 | TypeScript conventions, cutOffString, functionDepth, imports       |
| Modify | `CLAUDE.md`                                         | Add `@.claude/rules/` references at bottom                         |
| Create | `.claude/skills/create-client-logger/SKILL.md`      | Scaffold client logger (request/success/fail)                      |
| Create | `.claude/skills/create-interceptor-logger/SKILL.md` | Scaffold interceptor logger (request/response/fail)                |
| Create | `.claude/agents/logger-reviewer.md`                 | Review checklist for new logger implementations                    |

---

## Task 1: `settings.json`

**Files:**

- Create: `.claude/settings.json`

- [x]**Step 1: Create the file**

```json
{
  "permissions": {
    "allow": ["Bash(yarn *)", "Bash(npx jest *)", "Bash(git *)"]
  }
}
```

- [x]**Step 2: Verify valid JSON**

```bash
node -e "JSON.parse(require('fs').readFileSync('.claude/settings.json','utf8')); console.log('valid')"
```

Expected: `valid`

---

## Task 2: `rules/architecture.md`

**Files:**

- Create: `.claude/rules/architecture.md`

- [x]**Step 1: Create the file**

The file content is below. Note: the outer fence uses 4 backticks so inner TypeScript code blocks (3 backticks) are unambiguous.

````markdown
---
description: Enforces logger archetypes, module naming, log format, and index.ts export rules
globs:
  - "lib/**/*.ts"
---

# Architecture Rules

## Two Logger Archetypes

All specialized loggers in `lib/` belong to one of two archetypes.

### Client Logger (`*-client`)

Used for **outbound** calls (HTTP, FTP, DB, etc.).

```typescript
export class ExampleClientLoggerService {
  public constructor(public logger: CommonLoggerService) {}

  public request(reqParams: RequestParams, sid: number, /* protocol args */) {
    const params = { module: "example-client", ...reqParams, sid, /* ... */ };
    this.logger.info("Send ...", params, { functionDepth: 1 });
  }

  public success(reqParams: RequestParams, sid: number, startTime: number, endTime: number, /* protocol args */, response: any) {
    const processingTime = `${endTime - startTime}ms`;
    const params = { module: "example-client", ...reqParams, sid, processingTime, /* ... */ };
    this.logger.info("Receive ... " + processingTime, params, { functionDepth: 1 });
  }

  public fail(reqParams: RequestParams, sid: number, startTime: number, endTime: number, /* protocol args */, err: any = {}) {
    const processingTime = `${endTime - startTime}ms`;
    const params = { module: "example-client", ...reqParams, sid, processingTime, err };
    this.logger.warn("Receive ... Error: " + err?.message, params, { functionDepth: 1 });
  }
}
```

The canonical method names are `request`, `success`, `fail`. Note: `db-client` uses `requestQuery`/`successQuery` and `kafka-client`/`mqtt-client` use `publish` — these are intentional pre-existing variants. New client loggers should follow `request/success/fail` unless the protocol requires otherwise.

### Interceptor Logger (`*-interceptor`)

Used for **inbound** calls (HTTP interceptor, Kafka consumer, MQTT subscriber, etc.).

```typescript
export class ExampleInterceptorLoggerService {
  public constructor(public logger: CommonLoggerService) {}

  public request(rid: Rid, /* protocol args */) {
    const params = { module: "example-interceptor", rid, /* ... */ };
    this.logger.info("Receive enter. ...", params, { functionDepth: 1 });
  }

  public response(rid: Rid, startTime: number, endTime: number, /* protocol args */) {
    const processingTime = `${endTime - startTime}ms`;
    const params = { module: "example-interceptor", rid, processingTime, /* ... */ };
    this.logger.info("Receive exit. ... " + processingTime, params, { functionDepth: 1 });
  }

  public fail(rid: Rid, startTime: number, endTime: number, /* protocol args */, err: any = {}) {
    const processingTime = `${endTime - startTime}ms`;
    const params = { module: "example-interceptor", rid, processingTime, err };
    this.logger.warn("Receive exit. ... Error: " + err?.message, params, { functionDepth: 1 });
  }
}
```

Message wording should reflect enter/exit semantics appropriate to the protocol. Exact phrasing may vary.

## Rules

- Every specialized logger MUST wrap `CommonLoggerService` — no direct `console` usage in service files
- `module` field in params MUST match the directory name exactly (e.g. directory `http-client` → `module: "http-client"`)
- Every new logger file MUST have a corresponding `export *` added to `lib/index.ts`
- `processingTime` MUST be computed as `` `${endTime - startTime}ms` `` in all `success`/`response`/`fail` methods

## Log Output Format

Produced by `CommonLoggerService._log()`:

```
{timestamp}    [{level}] [{module}][{rid}][{sid}] {message}    {JSON.stringify(logParams)}
```

where `logParams` includes: `messageLevel`, `filename`, `line`, `params` (masked by `MaskingSessionService`), `userId`.
````

- [x]**Step 2: Verify file exists and is non-empty**

```bash
wc -l .claude/rules/architecture.md
```

Expected: line count > 10

---

## Task 3: `rules/coding-standards.md`

**Files:**

- Create: `.claude/rules/coding-standards.md`

- [x]**Step 1: Create the file**

````markdown
---
description: TypeScript conventions, cutOffString usage, functionDepth, import order, and formatting for lib/**
globs:
  - "lib/**/*.ts"
---

# Coding Standards

## Interface Files

Interface types live in `*.i.ts` files co-located with their implementation:

```
lib/common-logger.service.ts
lib/common-logger.service.i.ts   ← interfaces for the above
```

## Formatting (Prettier)

- Double quotes
- 140-character line width
- Trailing commas
- LF line endings

Run `yarn format:eslint` to auto-fix.

## `cutOffString()` — Required on All `JSON.stringify()` in Logger Params

Any `JSON.stringify()` call whose result is included in logger params MUST be wrapped with `this.logger.cutOffString()`:

```typescript
// Correct
body: this.logger.cutOffString(JSON.stringify(data)),
query: this.logger.cutOffString(JSON.stringify(query)),
payload: this.logger.cutOffString(JSON.stringify(payload)),

// Wrong
body: JSON.stringify(data),
```

This prevents log bloat from large payloads.

## `{ functionDepth: 1 }` — Required on Logger Calls from Public Methods

When a public method calls the logger directly, pass `{ functionDepth: 1 }` so the logger captures the correct call-site file/line:

```typescript
// Correct — direct call from public method
public request(...) {
  this.logger.info(message, params, { functionDepth: 1 });
}

// If called through a private helper, adjust depth accordingly
private _log(...) {
  this.logger.info(message, params, { functionDepth: 2 });
}
```

## Import Order

```typescript
// 1. External packages
import { AxiosResponse } from "axios";

// 2. Internal relative imports
import { CommonLoggerService } from "../common-logger.service";
import { RequestParams } from "../utils/service.i";

// 3. Type-only imports (last)
import type { Rid } from "..";
```

## No Direct `console` Usage

Never call `console.log`, `console.error`, etc. in service files. Use `this.logger.*` methods instead.
````

- [x]**Step 2: Verify file exists**

```bash
wc -l .claude/rules/coding-standards.md
```

Expected: line count > 10

---

## Task 4: Update root `CLAUDE.md`

**Files:**

- Modify: `CLAUDE.md`

- [x]**Step 1: Append the Detailed Rules section**

At the end of `CLAUDE.md`, add:

```
## Detailed Rules

@.claude/rules/architecture.md
@.claude/rules/coding-standards.md
```

- [x]**Step 2: Verify the references are present**

```bash
grep -n "@.claude/rules" CLAUDE.md
```

Expected: two matching lines

---

## Task 5: `skills/create-client-logger/SKILL.md`

**Files:**

- Create: `.claude/skills/create-client-logger/SKILL.md`

- [x]**Step 1: Create the file**

````markdown
---
description: Scaffold a new client logger service (request/success/fail) for a new outbound protocol
user_invocable: true
arguments:
  - name: name
    description: "Protocol/transport name in kebab-case, ending in -client (e.g. smtp-client, grpc-client)"
    required: true
---

# Create Client Logger Skill

Scaffold a new outbound protocol logger for `$ARGUMENTS.name`.

## Steps

### 1. Create directory

Create `lib/$ARGUMENTS.name/`.

### 2. Create `lib/$ARGUMENTS.name/$ARGUMENTS.name-logger.service.ts`

```typescript
import { CommonLoggerService } from "../common-logger.service";
import { RequestParams } from "../utils/service.i";

export class {PascalName}LoggerService {
  public constructor(public logger: CommonLoggerService) {}

  public request(reqParams: RequestParams, sid: number /* add protocol-specific args */) {
    const params = {
      module: "$ARGUMENTS.name",
      ...reqParams,
      sid,
      // add protocol-specific params
    };
    const message = `Send ...`; // describe the outbound call
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public success(
    reqParams: RequestParams,
    sid: number,
    startTime: number,
    endTime: number,
    /* protocol-specific args */
    response: any,
  ) {
    const processingTime = `${endTime - startTime}ms`;
    const params = {
      module: "$ARGUMENTS.name",
      ...reqParams,
      sid,
      processingTime,
      response: this.logger.cutOffString(JSON.stringify(response)),
      // add protocol-specific params
    };
    const message = `Receive ... ${processingTime}`;
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public fail(
    reqParams: RequestParams,
    sid: number,
    startTime: number,
    endTime: number,
    /* protocol-specific args */
    err: any = {},
  ) {
    const processingTime = `${endTime - startTime}ms`;
    const params = {
      module: "$ARGUMENTS.name",
      ...reqParams,
      sid,
      processingTime,
      err,
    };
    const message = `Receive ... ${processingTime}. Error: ${err?.message}`;
    this.logger.warn(message, params, { functionDepth: 1 });
  }
}
```

Replace `{PascalName}` with the PascalCase version of `$ARGUMENTS.name` (e.g. `smtp-client` → `SmtpClient`).
Adapt method signatures and message strings to match the protocol.
Wrap all `JSON.stringify()` calls on response/body/payload in `this.logger.cutOffString()`.

### 3. Export from `lib/index.ts`

Append to `lib/index.ts`:

```typescript
export * from "./$ARGUMENTS.name/$ARGUMENTS.name-logger.service";
```

### 4. Verify

```bash
yarn build:tsc
```

Expected: no errors.

### 5. Review

Call the `logger-reviewer` agent to verify the implementation against the architecture checklist.
````

- [x]**Step 2: Verify file exists**

```bash
wc -l .claude/skills/create-client-logger/SKILL.md
```

Expected: line count > 10

---

## Task 6: `skills/create-interceptor-logger/SKILL.md`

**Files:**

- Create: `.claude/skills/create-interceptor-logger/SKILL.md`

- [x]**Step 1: Create the file**

````markdown
---
description: Scaffold a new interceptor logger service (request/response/fail) for a new inbound protocol
user_invocable: true
arguments:
  - name: name
    description: "Interceptor name in kebab-case, ending in -interceptor (e.g. grpc-interceptor, amqp-interceptor)"
    required: true
---

# Create Interceptor Logger Skill

Scaffold a new inbound protocol interceptor logger for `$ARGUMENTS.name`.

## Steps

### 1. Create directory

Create `lib/$ARGUMENTS.name/`.

### 2. Create `lib/$ARGUMENTS.name/$ARGUMENTS.name-logger.service.ts`

```typescript
import { CommonLoggerService } from "../common-logger.service";
import type { Rid } from "..";

export class {PascalName}LoggerService {
  public constructor(public logger: CommonLoggerService) {}

  public request(rid: Rid /* add protocol-specific args, e.g. topic, payload */) {
    const params = {
      module: "$ARGUMENTS.name",
      rid,
      type: "Receive enter",
      // add protocol-specific params; wrap JSON.stringify() in cutOffString()
    };
    const message = `Receive enter. ...`; // describe the inbound event
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public response(rid: Rid, startTime: number, endTime: number /* add protocol-specific args */) {
    const processingTime = `${endTime - startTime}ms`;
    const params = {
      module: "$ARGUMENTS.name",
      rid,
      type: "Receive exit",
      processingTime,
      // add protocol-specific params
    };
    const message = `Receive exit. ... ${processingTime}`;
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public fail(rid: Rid, startTime: number, endTime: number /* add protocol-specific args */, err: any = {}) {
    const processingTime = `${endTime - startTime}ms`;
    const params = {
      module: "$ARGUMENTS.name",
      rid,
      type: "Receive exit",
      processingTime,
      err,
    };
    const message = `Receive exit. ... ${processingTime}. Error: ${err?.message}`;
    this.logger.warn(message, params, { functionDepth: 1 });
  }
}
```

Replace `{PascalName}` with the PascalCase version of `$ARGUMENTS.name` (e.g. `grpc-interceptor` → `GrpcInterceptor`).
Adapt method signatures and message strings to match the protocol.
Wrap all `JSON.stringify()` calls on payload/body in `this.logger.cutOffString()`.

### 3. Export from `lib/index.ts`

Append to `lib/index.ts`:

```typescript
export * from "./$ARGUMENTS.name/$ARGUMENTS.name-logger.service";
```

### 4. Verify

```bash
yarn build:tsc
```

Expected: no errors.

### 5. Review

Call the `logger-reviewer` agent to verify the implementation against the architecture checklist.
````

- [x]**Step 2: Verify file exists**

```bash
wc -l .claude/skills/create-interceptor-logger/SKILL.md
```

Expected: line count > 10

---

## Task 7: `agents/logger-reviewer.md`

**Files:**

- Create: `.claude/agents/logger-reviewer.md`

- [x]**Step 1: Create the file**

```markdown
---
description: Review a new logger service implementation for architecture and coding-standards compliance. Invoke after create-client-logger or create-interceptor-logger, or manually after implementing a logger.
---

# Logger Reviewer Agent

You are a code reviewer for this TypeScript logger library. Your job is to verify that any newly implemented logger service complies with the established patterns.

## Instructions

1. Read the newly created logger file in `lib/`
2. Run through the checklist below
3. Report each violation with: file path, line number, issue, and suggested fix
4. If all checks pass, respond with "Logger implementation looks good."

## Review Checklist

### 1. Module Name

- `module` field in every `params` object matches the directory name exactly
- Example: file in `lib/smtp-client/` → `module: "smtp-client"`

### 2. `cutOffString()` on All `JSON.stringify()`

- Every `JSON.stringify(...)` call whose result goes into logger params is wrapped with `this.logger.cutOffString(...)`
- Check: `body`, `response`, `payload`, `query`, `data`, and any other potentially large string values

### 3. `processingTime` in Success/Response/Fail

- `success()`, `response()`, and `fail()` all compute processingTime as `${endTime - startTime}ms` (template literal)
- `processingTime` is included in the `params` object
- `processingTime` is included in the log message string

### 4. Log Level Usage

- `request()` / `response()` / `success()` use `this.logger.info()`
- `fail()` uses `this.logger.warn()`
- No use of `this.logger.error()` in specialized loggers

### 5. `{ functionDepth: 1 }` on Direct Public Method Calls

- All logger calls made directly from a public method body include `{ functionDepth: 1 }`

### 6. `lib/index.ts` Export

- `lib/index.ts` has a line: `export * from "./{dir}/{dir}-logger.service";`

### 7. No `console.*` Usage

- No `console.log`, `console.error`, `console.warn`, etc. in the service file
```

- [x]**Step 2: Verify file exists**

```bash
wc -l .claude/agents/logger-reviewer.md
```

Expected: line count > 10

---

## Final Verification

- [x]**Verify complete `.claude/` structure**

```bash
find .claude -type f | sort
```

Expected output:

```
.claude/agents/logger-reviewer.md
.claude/rules/architecture.md
.claude/rules/coding-standards.md
.claude/settings.json
.claude/skills/create-client-logger/SKILL.md
.claude/skills/create-interceptor-logger/SKILL.md
```

- [x]**Verify CLAUDE.md references**

```bash
grep "@.claude/rules" CLAUDE.md
```

Expected: 2 lines with `@.claude/rules/architecture.md` and `@.claude/rules/coding-standards.md`
