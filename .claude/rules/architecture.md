---
description: Enforces logger archetypes, module naming, log format, and index.ts export rules
globs:
  - "lib/**/*.ts"
---

# Architecture Rules

## Two specialized-logger archetypes

All `*LoggerService` classes in `lib/` belong to one of two archetypes. Each one wraps `CommonLoggerService` via a pino child logger bound with `{ module: "<directory-name>" }` — the `module` is NOT passed per-call.

### Client logger (`*-client`) — outbound calls

```typescript
import type { Logger as PinoLogger } from "pino";
import { CommonLoggerService } from "../common-logger.service";
import { calcProcessingTime, getErrorMessage, stripUrlQuery } from "../utils/helper-functions";

export class ExampleClientLoggerService {
  private readonly module = "example-client";
  private readonly pino: PinoLogger;

  public constructor(public logger: CommonLoggerService) {
    this.pino = logger.child({ module: this.module });
  }

  public request(input: { /* … */ }) {
    this.pino.info({ /* params */ }, `Send …`);
  }

  public success(input: { /* startTime, endTime, … */ }) {
    const processingTime = calcProcessingTime(input.startTime, input.endTime);
    this.pino.info({ /* params, processingTime */ }, `Receive … ${processingTime}`);
  }

  public fail(input: { /* err, … */ }) {
    const processingTime = calcProcessingTime(input.startTime, input.endTime);
    this.pino.warn({ /* params, err, processingTime */ }, `Receive … Error: ${getErrorMessage(input.err)}`);
  }
}
```

Canonical method names: `request`, `success`, `fail`. Variants are acceptable only when the protocol genuinely requires it (e.g. `publish` for fire-and-forget). New protocols should default to `request/success/fail`.

### Interceptor logger (`*-interceptor`) — inbound calls

```typescript
public request(input: …) {
  this.pino.info({ /* params */ }, `Receive enter. …`);
}

public response(input: …) {
  const processingTime = calcProcessingTime(input.startTime, input.endTime);
  this.pino.info({ /* params, processingTime */ }, `Receive exit. … ${processingTime}`);
}

public fail(input: …) {
  const processingTime = calcProcessingTime(input.startTime, input.endTime);
  this.pino.warn({ /* params, err, processingTime */ }, `Receive exit. … Error: ${getErrorMessage(input.err)}`);
}
```

## Rules

- Every specialized logger MUST wrap `CommonLoggerService` and create a pino child logger in its constructor — no direct `console` usage in service files.
- The `module` value in `logger.child({ module })` MUST match the directory name (e.g. `http-client/` → `module: "http-client"`).
- Every new logger directory MUST add an `index.ts` barrel and a corresponding re-export in `lib/index.ts`.
- `processingTime` MUST be computed as `` `${endTime - startTime}ms` `` (helper: `calcProcessingTime`).
- Pass payload/body objects **raw** — never pre-stringify with `JSON.stringify` before handing to the logger. Pino + redact walk objects, not strings.
- URLs interpolated into `msg` MUST go through `stripUrlQuery(url)` to avoid query-string token leaks. Keep the full URL in structured `params.url`.
- Use the shared `getErrorMessage(err)` from `utils/helper-functions` — don't duplicate the helper inside service files.

## Log line shape

Pino-emitted JSON looks like:

```json
{
  "level": 30,
  "time": "2026-05-16T17:00:00.000Z",
  "module": "http-client",
  "rid": "uuid",
  "messageLevel": "Info",
  "params": { "method": "GET", "url": "/api", "body": { /* raw object */ } },
  "msg": "Send GET /api"
}
```

- `module` is a top-level child-logger binding — **observability queries target `.module`, not `.params.module`**.
- `params` is the per-call structured payload (post-redact).
- URL query strings are stripped from `msg`; full URL stays in `params.url` (mask via `redactPaths` if needed).
