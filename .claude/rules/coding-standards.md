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
