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
