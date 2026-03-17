# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Build
yarn build          # Clean, compile TypeScript, copy type definitions
yarn build:tsc      # TypeScript compilation only (no clean)

# Test
yarn test           # Jest in watch mode
yarn test:ci        # Jest in CI mode (single-threaded, with coverage)

# Lint / Format
yarn lint           # ESLint check on lib/**/*.ts
yarn format:eslint  # ESLint with auto-fix

# Release
yarn release        # Full pipeline: clear → lint → test:ci → build
```

Single test file:

```bash
npx jest lib/path/to/file.spec.ts
```

Coverage threshold is **80%** for statements, branches, functions, and lines (enforced in CI).

## Architecture

TypeScript logger library. Source in `lib/`, built output in `dist/`. Yarn 1 (classic).

### Core Services

**`CommonLoggerService`** (`lib/common-logger.service.ts`) — Central logger. Reads `LOG_LEVEL` env var (`trace|debug|info|warn|error|fatal`) to filter output. Formats structured log lines via `_log()`:

```
{timestamp}    [{level}] [{module}][{rid}][{sid}] {message}    {JSON.stringify(logParams)}
```

`logParams` wraps every call: `{ messageLevel, filename, line, params (masked), userId }`.

Key methods: `info/warn/error/trace/debug/fatal/verbose`. The `error()` method also emits a second `trace`-level line with the stack trace.

Helper methods used in specialized loggers:
- `cutOffString(input, maxLength?)` — truncates strings to prevent log bloat (default 1,000,000 chars)
- `getFileLine(functionDepth?)` — captures call-site filename/line via stack inspection; depth matters
- `setLoggerMasking(params)` — delegates to `MaskingSessionService`

**`RequestInformationService`** (`lib/request-information/`) — Static map keyed by `Rid` (`number | string`) storing `{ rid, userId, accessToken }` per request. IDs are cyclic counters (1–99,999,999) with optional string prefix. Used by `CommonLoggerService` to resolve `userId` for log params.

**`MaskingSessionService`** (`lib/masking-session/`) — Masks sensitive fields in log params. Call `setMasking(keyNames[])` once at startup; `getMasking(params)` redacts matched keys with `*****` using regex (handles nested JSON strings too). Note: `body` is explicitly excluded from the masking key list.

### Specialized Loggers

Each lives in its own directory under `lib/` and wraps `CommonLoggerService`:

| Directory | Class | Pattern |
|---|---|---|
| `http-client/` | `HttpClientLoggerService` | `request / success / fail` |
| `ftp-client/` | `FtpClientLoggerService` | `request / success / fail` |
| `db-client/` | `DbClientLoggerService` | `requestQuery / successQuery / failQuery` (variant) |
| `kafka-client/` | `KafkaClientLoggerService` | `publish` (variant) |
| `mqtt-client/` | `MqttClientLoggerService` | `publish` (variant) |
| `http-interceptor/` | `HttpInterceptorLoggerService` | `request / response / fail` |
| `kafka-interceptor/` | `KafkaInterceptorLoggerService` | `request / response / fail` |
| `mqtt-interceptor/` | `MqttInterceptorLoggerService` | `request / response / fail` |

**Client loggers** (`*-client`) handle outbound calls — `success`/`fail` compute `processingTime = \`${endTime - startTime}ms\``.

**Interceptor loggers** (`*-interceptor`) handle inbound calls — `request` logs enter, `response` logs exit, both compute `processingTime`.

All specialized loggers use `logger.warn` for `fail` and `logger.info` for all other methods.

### Exports

`lib/index.ts` is the single public entry point. Every new logger must be exported from it. Note: `lib/ibm-cos/` is referenced in `index.ts` but the directory does not exist — dangling export, do not fix without investigating.

## Code Style

- **Prettier**: double quotes, 140-char line width, trailing commas, LF endings (`.prettierrc`)
- **ESLint**: NestJS plugin + `@typescript-eslint`; run `yarn format:eslint` to auto-fix
- Pre-commit hook runs lint-staged (Prettier + ESLint auto-fix)
- Interface files named `*.i.ts`, co-located with their implementation

## Detailed Rules

@.claude/rules/architecture.md
@.claude/rules/coding-standards.md
