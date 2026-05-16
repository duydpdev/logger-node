# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Build
yarn build              # tsc check + vite library bundle (ESM + CJS + .d.ts)

# Test
yarn test               # vitest run (single shot)
yarn test:watch         # vitest watch mode
yarn test:coverage      # vitest run with v8 coverage report

# Lint / Format
yarn lint               # ESLint check
yarn lint:fix           # ESLint auto-fix
yarn prettier:fix       # Prettier auto-fix

# Release
yarn release            # semantic-release
```

Single test file:

```bash
npx vitest run lib/path/to/file.spec.ts
```

Coverage threshold is **80%** for statements, branches, functions, and lines (enforced in `vitest.config.ts`).

## Architecture

TypeScript logger library. Source in `lib/`, built output in `dist/`. Yarn 4 (PnP).

### Core services

**`CommonLoggerService`** (`lib/common-logger.service.ts`) — Wraps a `pino` instance. Construction-time-only config (no `configure()` method). Materialized via `createLogger(opts)` (preferred) or `getDefaultLogger(opts)` (first-call-wins singleton).

Key methods: `info/warn/error/trace/debug/fatal/verbose`. `error()` accepts `Error | string | BaseLogParams` as the 2nd arg; string is a DEV.5 deprecation bridge that synthesizes an Error and logs a deprecation warn.

Helper methods on the service:
- `child(bindings)` — returns a pino child logger (used by specialized loggers)
- `cutOffString(input, maxLength?)` — string truncation
- `checkLevelLog(level)` — delegate to `pinoLogger.isLevelEnabled`
- `stringifyForLog(input)` — defensive `JSON.stringify`

Redaction is two-layer:
1. **pino `redact.paths`** — JSONPath, single-level wildcard. Defaults cover `headers.authorization`/`cookie`/`set-cookie`/`proxy-authorization`/`x-api-key` at depths 1–3.
2. **`formatters.log` deep walk** — recursive key-name match (`deepRedactByKey`). Defaults: `password`, `token`, `accessToken`, `secret`, `apiKey`. Caller-supplied keys/paths are **merged** with defaults.

**`RequestContextService`** (`lib/request-context/`) — `AsyncLocalStorage`-backed. Holds `{ rid, userId? }`. `accessToken` is intentionally NOT supported (leak risk). `userId` is NOT auto-injected into log params — caller must pass via `params.userId` if logged. `generateRid()` returns `crypto.randomUUID()`.

### Specialized loggers

Each lives in its own directory under `lib/` and wraps `CommonLoggerService` via a pino child logger bound with `{ module: "<directory-name>" }`. `module` appears as **top-level** field in JSON output (sibling of `level`/`time`/`msg`).

| Directory | Class | Pattern |
|---|---|---|
| `http-client/` | `HttpClientLoggerService` | `request / success / fail` |
| `http-interceptor/` | `HttpInterceptorLoggerService` | `request / response / fail` |
| `rabbitmq-client/` | `RabbitMQClientLoggerService` | `publish` |
| `rabbitmq-interceptor/` | `RabbitMQInterceptorLoggerService` | `request / response / fail` |

**Client loggers** log outbound calls — `success`/`fail` compute `processingTime`. **Interceptor loggers** log inbound — `request` on enter, `response` on exit. URLs in `msg` are scrubbed via `stripUrlQuery()`; full URL retained in `params.url`.

### `@UseLogger` decorator

`lib/use-logger/use-logger.decorator.ts`. Wraps class methods with enter/exit/error logs. Resolves logger via `getDefaultLogger()` per-call (or via `options.logger` override). Args are stringified through `stringifyForLog` + truncated to 1KB — secrets still get masked by the redact layer.

### Exports

`lib/index.ts` is the single public entry. Re-exports from folder barrels (`./http-client` etc.), never from leaf files.

## Code style

- **Prettier:** double quotes, 140-char line width, trailing commas, LF endings
- **ESLint:** `@eslint/js` + `@typescript-eslint`. Run `yarn lint:fix` to auto-fix
- Pre-commit hook runs `lint-staged`
- Interface files named `*.i.ts`, co-located with their implementation
- `import type` for type-only imports

## Detailed rules

@.claude/rules/architecture.md
@.claude/rules/coding-standards.md
@.claude/rules/lessons.md
