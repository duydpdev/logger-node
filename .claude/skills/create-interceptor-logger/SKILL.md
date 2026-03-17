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
