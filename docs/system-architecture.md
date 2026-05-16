# System Architecture

## Stack

- **Runtime:** Node.js ≥20.10
- **Language:** TypeScript 5.9 (strict)
- **Logger backbone:** [pino](https://github.com/pinojs/pino) v10
- **Pretty printer (dev):** pino-pretty v13
- **Test runner:** vitest v4 + @vitest/coverage-v8
- **Build:** vite v7 + vite-plugin-dts (rollup-bundled `.d.ts`)
- **Linter:** ESLint (@eslint/js, @typescript-eslint) + Prettier
- **Package manager:** Yarn 4 (PnP)

## High-level component map

```
┌──────────────────────────────────────────────────────────────────┐
│                     Consumer Application                          │
└───────────┬──────────────────────────────────────┬───────────────┘
            │ createLogger / getDefaultLogger      │ @UseLogger
            ▼                                      ▼
┌────────────────────────┐    ┌─────────────────────────────────────┐
│  CommonLoggerService   │◀───│   UseLogger decorator                │
│  (pino instance)       │    │   (wraps class methods)              │
└──────┬─────┬───────────┘    └─────────────────────────────────────┘
       │     │
       │     │ .child({module})
       │     ▼
       │  ┌──────────────────────────────────────────────────────┐
       │  │ HttpClient/Interceptor/RabbitMQ Specialized Loggers   │
       │  │ (own pino child logger bound with `module`)           │
       │  └──────────────────────────────────────────────────────┘
       │
       ▼
┌─────────────────────────────────────────────────────────────────┐
│  pino                                                            │
│  • redact.paths   ← DEFAULT_REDACT_PATHS + user redactPaths      │
│  • formatters.log ← deepRedactByKey (recursive key-name mask)    │
│  • transport: pino-pretty (dev) | stdout (prod)                  │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│  RequestContextService (AsyncLocalStorage)                       │
│  • { rid, userId? }                                              │
│  • generateRid()  → crypto.randomUUID()                          │
│  • getRid() / getUserId() / getStore()                           │
└─────────────────────────────────────────────────────────────────┘
```

## Module dependency graph

```
lib/index.ts
 ├── common-logger.service.ts ─────────→ utils/helper-functions.ts (deepRedactByKey)
 │                              └──────→ request-context/request-context.service.ts
 ├── http-client/        ───→ common-logger.service.ts + utils/helper-functions.ts
 ├── http-interceptor/   ───→ common-logger.service.ts + utils/helper-functions.ts
 ├── rabbitmq-client/    ───→ common-logger.service.ts
 ├── rabbitmq-interceptor/ ─→ common-logger.service.ts + utils/helper-functions.ts
 ├── use-logger/         ───→ common-logger.service.ts + request-context + utils
 ├── request-context/    ───→ utils/helper-functions.ts (generateRid)
 └── utils/              ───→ node:crypto (randomUUID)
```

## Core design decisions

### Lazy factory, first-call-wins

`getDefaultLogger(opts)` materializes the pino logger only on first call. Subsequent calls ignore `opts` with a `console.warn`. Use `createLogger(opts)` for non-shared instances.

Rationale: avoid pino-pretty worker thread spawn at module-load time (esp. in tests).

### Construction-time-only config

No `configure()` method — `pinoLogger` is `readonly`. Specialized loggers cache `pinoLogger.child({ module })` at construction; mid-life reconfiguration would leave children stale. To change config, instantiate a fresh logger.

### Two-layer redaction

| Layer                      | Mechanism                | Scope                                        | When to use                                            |
| -------------------------- | ------------------------ | -------------------------------------------- | ------------------------------------------------------ |
| pino `redact.paths`        | JSONPath string match    | Specific known paths (single-level wildcard) | Path-specific masking (e.g. `*.headers.authorization`) |
| `formatters.log` deep walk | Recursive key-name match | Any depth                                    | Generic "password/token always masked"                 |

The custom `formatters.log` hook (`deepRedactByKey`) was added because pino redact only supports single-level wildcards. The hook walks objects+arrays before pino emit.

### Specialized loggers as child loggers

Each `*LoggerService` constructs a pino child logger bound with `{ module: "<name>" }`. `module` appears as **top-level** field in JSON output (not nested under `params`). This means observability queries should target `.module`, not `.params.module`.

### Request context

`AsyncLocalStorage`-backed. Caller wraps a request/message handler in `RequestContextService.run({ rid, userId? }, fn)` and any nested log call auto-attaches `rid`. `userId` is **never** auto-attached — caller must pass `{ userId: RequestContextService.getUserId() }` in params (avoids attribution leaks across async boundaries).

`accessToken` is intentionally **not** part of the context interface — passing auth tokens around to the logger is a leak vector.

## Log line shape

```json
{
  "level": 30,
  "time": "2026-05-16T17:00:00.000Z",
  "module": "http-client",
  "rid": "uuid",
  "messageLevel": "Info",
  "params": { "method": "GET", "url": "/api", "body": { ... } },
  "msg": "Send GET /api"
}
```

Notes:

- `module` is a top-level child-logger binding, not nested.
- `params` is the structured per-call payload (post-redact).
- `msg` is the human-readable message; URL query strings are stripped from `msg` (full URL retained in `params.url` and redacted via JSONPath if configured).

## Out of scope (current version)

- OpenTelemetry `trace_id` / `span_id` integration
- Pluggable transports beyond pino-pretty (file, Loki, syslog, OTLP)
- Decorator support for generators / async-iterators / getters / setters
