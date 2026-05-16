# Code Standards

## File naming

- **kebab-case** for `.ts` files (e.g. `http-client-logger.service.ts`).
- Long, descriptive names are encouraged — improves grep/LLM discovery.
- Interface types live in `*.i.ts` files co-located with their implementation.

## Module organization

- Each domain in its own directory under `lib/` with a barrel `index.ts`.
- `lib/index.ts` re-exports from folder barrels only — never from leaf files.
- Keep files under ~200 lines; extract helpers / interfaces when growing.

## Formatting (Prettier)

- Double quotes
- 140-character line width
- Trailing commas
- LF line endings
- `yarn lint:fix` / `yarn prettier:fix` to auto-fix.

## TypeScript

- `strict: true`
- Interfaces preferred over type aliases for object shapes (except sentinel types like `LogOptions = Record<string, never>`)
- `import type` for type-only imports
- No `any` unless wrapping unknown 3rd-party shapes — prefer `unknown` and narrowing

## Imports

```typescript
// 1. Node builtins
import { randomUUID } from "node:crypto";

// 2. External packages
import pino from "pino";
import type { Logger as PinoLogger } from "pino";

// 3. Internal relative imports
import { CommonLoggerService } from "../common-logger.service";

// 4. Local relative imports
import type { UseLoggerOptions } from "./use-logger.i";
```

## Logger usage in this codebase

- **Never call `console.*` in service files.** Use `this.logger.*` (or `this.pino.*` for the pre-bound child).
- Specialized loggers MUST construct a pino child via `logger.child({ module: "<name>" })` in the constructor.
- The `module` value MUST match the directory name (e.g. directory `http-client` → `module: "http-client"`).
- Pass log payloads as **raw objects**, not pre-stringified JSON. Pino + the redact layer walk objects, not strings.

## Redaction discipline

- Secrets at well-known paths → `redactPaths` (pino JSONPath).
- Secrets identified by key name regardless of depth → `redactKeys` (recursive walk).
- `DEFAULT_REDACT_KEYS` / `DEFAULT_REDACT_PATHS` already cover common cases — don't restate.
- Caller is responsible for `body`/`payload` field hygiene; the logger auto-masks `password`/`token`/`accessToken`/`secret`/`apiKey` at any depth.

## Specialized logger archetypes

### Client (outbound: HTTP, RabbitMQ publish, etc.)

```typescript
public constructor(public logger: CommonLoggerService) {
  this.pino = logger.child({ module: this.module });
}

public request(input: …) {
  this.pino.info({ /* params */ }, `Send …`);
}
public success(input: …) {
  const processingTime = calcProcessingTime(startTime, endTime);
  this.pino.info({ /* params, processingTime */ }, `Receive …`);
}
public fail(input: …) {
  this.pino.warn({ /* params, err */ }, `Receive … Error: ${getErrorMessage(err)}`);
}
```

### Interceptor (inbound: HTTP, queue consume, etc.)

```typescript
public request(input: …) {
  this.pino.info({ /* params */ }, `Receive enter …`);
}
public response(input: …) {
  this.pino.info({ /* params, processingTime */ }, `Receive exit …`);
}
public fail(input: …) {
  this.pino.warn({ /* params, err */ }, `Receive exit … Error: ${getErrorMessage(err)}`);
}
```

## URL sanitization

When interpolating URLs into `msg`, always pass through `stripUrlQuery(url)` to prevent query-string token leakage. Full URL stays in structured `params.url` (mask via `redactPaths` if needed).

## Error helpers

- Use `getErrorMessage(err)` from `utils/helper-functions` to extract a safe message string.
- For decorator / catch-block error logs, run the message through `stripControlChars()` before interpolation.

## Tests

- Mock pino at the top of every spec file (no real worker spawn).
- Cover both halves of redaction tests: secret IS masked AND benign value byte-identical.
- Use `_resetDefaultLoggerForTest()` in `beforeEach` when testing default-logger semantics.
- Coverage thresholds enforced: **statements / branches / functions / lines ≥ 80%**.
