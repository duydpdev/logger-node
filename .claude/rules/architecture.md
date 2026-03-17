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
