---
description: TypeScript conventions, cutOffString usage, import order, and formatting for lib/**
globs:
  - "lib/**/*.ts"
---

# Coding Standards

## Interface files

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

Run `yarn lint:fix` (ESLint+Prettier integrated) or `yarn prettier:fix` (Prettier only).

## `cutOffString()` — use when emit size matters

`this.logger.cutOffString(input, maxLength?)` truncates strings to prevent log bloat. It is **no longer mandatory** on every payload — pino now serializes objects directly, so per-call truncation only matters when an individual field is known to be huge (e.g. base64 blobs, large response bodies).

The `@UseLogger` decorator already truncates stringified args to 1KB. Specialized loggers no longer wrap `JSON.stringify(payload)` in `cutOffString` by default — pass raw objects and let pino handle serialization.

## Logger calls from public methods

No special `{ functionDepth }` option needed — `getFileLine` and the stack-walk logic were removed. Just call `this.logger.info(msg, params)` or `this.pino.info(params, msg)` directly.

## Import order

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

## No direct `console` usage

Never call `console.log`, `console.error`, etc. in service files. Use `this.logger.*` (or `this.pino.*` for the pre-bound child). The only legitimate `console.warn` callers are the deprecation bridges in `common-logger.service.ts` (string-stack `error()` arg) and `request-context.service.ts` (numeric Rid).

## Tests

- Always mock `pino` at the top of spec files — never let the real worker thread spawn during tests.
- Call `_resetDefaultLoggerForTest()` in `beforeEach` when tests interact with `getDefaultLogger()`.
- For redaction tests, assert BOTH halves: secret IS masked AND benign value byte-identical.
- Coverage threshold ≥80% for statements / branches / functions / lines.
