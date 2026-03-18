# Logger Library Refactor — Pino-first Architecture

**Date:** 2026-03-18
**Approach:** B — Pino-first, dùng triệt để pino features
**Breaking changes:** Yes — major version bump required (see Section 6)

---

## Goals

1. Giảm code lặp trong `CommonLoggerService` và specialized loggers
2. Thay `console.log` bằng pino — performance + customization (màu sắc, ghi file, transport)
3. JSON format production (SigNoz/IBM ready), pino-pretty dev
4. Tối ưu performance (bỏ `new Error().stack` khi production)
5. Type safety — bỏ `any`, define interfaces cho params
6. Fix bugs và cleanup code thừa

---

## Scope

### In scope

- Refactor `CommonLoggerService` — pino core, gộp 6 methods lặp
- Refactor specialized loggers (`http-client`, `http-interceptor`) — extract `module`, shared helper
- Pino setup: level management, timestamp, serializers, transport
- Type safety: interfaces cho `BaseLogParams`, `ClientLogParams`, `InterceptorLogParams`
- Bug fixes: `checkLevelLog()` console.log, `verbose`/`trace` duplicate
- Cleanup: xóa `ICommonWriter`, `ILogLevel`, `_log()`, 6 boolean flags, `dayjs`, `HelperFunctions.getLogLevel()`
- Write tests (no tests exist currently) — coverage >= 80%

### Out of scope

- Thêm loggers mới (ftp, db, kafka, mqtt)
- Thay đổi public API signatures của specialized loggers (method names & parameters)

---

## Section 1: CommonLoggerService Refactor

### Before

6 log methods (`verbose`, `trace`, `debug`, `info`, `warn`, `fatal`) gần như identical — copy-paste chỉ khác `messageLevel` string và boolean flag. Tự quản lý level bằng 6 boolean flags. Dùng `dayjs` format timestamp. `_log()` tự build format string.

### After

```typescript
import pino from "pino";
import type { Level } from "pino";

import { LogOptions, BaseLogParams } from "./common-logger.service.i";
import { RequestInformationService } from "./request-information";
import { MaskingSessionService } from "./masking-session/masking-session.service";

// ------------------------------------------------------------------------------------------------

const isDev = process.env.NODE_ENV !== "production";

export class CommonLoggerService {
  public pinoLogger: pino.Logger;

  constructor(
    public requestInformationService: RequestInformationService,
    public maskingSessionService: MaskingSessionService,
  ) {
    this.pinoLogger = pino({
      level: process.env.LOG_LEVEL || "info",
      timestamp: pino.stdTimeFunctions.isoTime,
      ...(isDev && {
        transport: {
          target: "pino-pretty",
          options: {
            colorize: true,
            translateTime: "yyyy-mm-dd HH:MM:ss.l",
            ignore: "pid,hostname",
          },
        },
      }),
    });
  }

  // 1 private method thay 6 methods lặp
  private _emit(level: Level, msg: string, params: BaseLogParams, options: LogOptions = {}) {
    const logParams = {
      messageLevel: level.charAt(0).toUpperCase() + level.slice(1),
      ...this.getFileLine(options),
      params: this.maskingSessionService.getMasking(params),
      userId: params.rid ? this.requestInformationService.get(params.rid).userId : undefined,
    };
    this.pinoLogger[level](logParams, msg);
  }

  // Public methods — 1-liners
  public info(msg: string, params: BaseLogParams = {} as BaseLogParams, options: LogOptions = {}) {
    this._emit("info", msg, params, options);
  }
  public warn(msg: string, params: BaseLogParams = {} as BaseLogParams, options: LogOptions = {}) {
    this._emit("warn", msg, params, options);
  }
  public error(msg: string, stackTrace?: string, params: BaseLogParams = {} as BaseLogParams, options: LogOptions = {}) {
    this._emit("error", msg, params, options);
    this._emit("trace", msg, { ...params, stackTrace }, options);
  }
  public trace(msg: string, params: BaseLogParams = {} as BaseLogParams, options: LogOptions = {}) {
    this._emit("trace", msg, params, options);
  }
  public debug(msg: string, params: BaseLogParams = {} as BaseLogParams, options: LogOptions = {}) {
    this._emit("debug", msg, params, options);
  }
  public fatal(msg: string, params: BaseLogParams = {} as BaseLogParams, options: LogOptions = {}) {
    this._emit("fatal", msg, params, options);
  }

  // verbose = alias of trace
  public verbose(msg: string, params: BaseLogParams = {} as BaseLogParams, options: LogOptions = {}) {
    this._emit("trace", msg, params, options);
  }

  public get log() {
    return this.info;
  }

  // getFileLine — dev only, skip Error().stack in production
  public getFileLine(options: LogOptions = {}): { filename?: string; line?: number } {
    if (!isDev) return {};
    try {
      const splitCount = (options.functionDepth ?? 0) + 4; // +4 accounts for: Error / getFileLine / _emit / publicMethod
      const stack = new Error().stack;
      const component = stack
        ? stack
            .split(/\n +at /)
            [splitCount].trim()
            .split(/\s/)[1]
            .replaceAll(/\(|\)/g, "")
        : "";
      return {
        filename: component.replace(process.cwd(), "").substring(1).split(":")[0],
        line: Number(component.split(":")[1]),
      };
    } catch {
      return {};
    }
  }

  // cutOffString — giữ public cho backward compat + specialized loggers vẫn dùng
  public cutOffString(input: string, maxLength = 1000000): string {
    try {
      if (!input || input.length < maxLength) return input;
      return input.substring(0, maxLength) + " ...";
    } catch {
      return input;
    }
  }

  public checkLevelLog(level: string): boolean {
    return this.pinoLogger.isLevelEnabled(level as Level);
  }

  public setLoggerMasking(params: string[] = []) {
    this.maskingSessionService.setMasking(params);
  }
}

export const commonLogger = new CommonLoggerService(new RequestInformationService(), new MaskingSessionService());
```

### Key design decisions

- **`pinoLogger`** (not `logger`): Property renamed from `writer` to `pinoLogger` to avoid collision with `this.logger` in specialized loggers (where `this.logger` = `CommonLoggerService` instance).
- **`level: Level`** (not `string`): `_emit()` uses `pino.Level` type (`"fatal" | "error" | "warn" | "info" | "debug" | "trace"`) for type-safe indexing.
- **`{} as BaseLogParams`**: Default params cast to satisfy TypeScript since `module` is optional (see Section 3).
- **`verbose()` as full method**: Not `this.trace.bind(this)` — avoids subtle issues with mock/override in tests.
- **`getFileLine()` stays `public`**: Keeps backward compatibility for consumers who may call it directly. Signature changes from `(functionDepth: number)` to `(options: LogOptions)`.
- **`cutOffString()` stays**: Pino serializers only apply to top-level log keys, but `body` is nested inside `params`. Serializer would NOT fire. Specialized loggers continue to wrap `this.logger.cutOffString(JSON.stringify(...))` explicitly.
- **`error()` signature quirk**: `error(msg, stackTrace?, params?, options?)` — calling `error("msg", someParams)` would assign params to `stackTrace`. This is an existing API design; not changed in this refactor to avoid breaking consumers.

### Removed

- `ICommonWriter` interface
- `ILogLevel` interface (dead code after removing `HelperFunctions.getLogLevel()`)
- `_log()` method (self-formatting)
- 6 boolean flags (`logTrace`, `logInfo`, `logWarn`, `logError`, `logDebug`, `logFatal`)
- `dateFormat` export + `dayjs` import
- `HelperFunctions.getLogLevel()` — replaced by `pino.isLevelEnabled()`
- `logLevel` module-level export

---

## Section 2: Specialized Loggers Refactor

### Shared helper

```typescript
// lib/utils/helper-functions.ts
export function calcProcessingTime(startTime: number, endTime: number): string {
  return `${endTime - startTime}ms`;
}
```

Note: `HelperFunctions` class may be emptied after removing `getLogLevel()`. If so, remove the class and keep only the standalone `calcProcessingTime()` function export.

### Changes to specialized loggers

1. **`module`** — `private readonly module = "xxx"` thay vì hardcode mỗi method
2. **`processingTime`** — dùng `calcProcessingTime()` helper
3. **`cutOffString` wrap** — **giữ nguyên** `this.logger.cutOffString(JSON.stringify(...))` (pino serializer không xử lý nested fields)
4. **Public API** — giữ nguyên method signatures, consumer không bị break

### HttpClientLoggerService example

- `module` → `private readonly module = "http-client"`
- `const processingTime = \`${endTime - startTime}ms\``→`calcProcessingTime(startTime, endTime)`
- `this.logger.cutOffString(JSON.stringify(data))` → **giữ nguyên** (serializer không cover nested `body`)

### HttpInterceptorLoggerService

- Tương tự: `module` property, `calcProcessingTime()`, giữ `cutOffString` wrap

---

## Section 3: Type Safety

### Updated interfaces in `lib/common-logger.service.i.ts`

```typescript
import type { Rid } from "./utils/service.i";

export interface LogOptions {
  functionDepth?: number;
}

export interface BaseLogParams {
  rid?: Rid;
  sid?: number;
  module?: string; // optional — CommonLoggerService có thể nhận params rỗng
  [key: string]: unknown; // allow extra fields từ specialized loggers
}

export interface ClientLogParams extends BaseLogParams {
  module: string; // required cho specialized loggers
  method: string;
  url?: string;
  body?: string;
  status?: number;
  processingTime?: string;
  headers?: object;
  config?: object;
  err?: unknown;
}

export interface InterceptorLogParams extends BaseLogParams {
  module: string;
  type?: "Request" | "Response";
  method: string;
  url: string;
  body?: string;
  status?: number;
  processingTime?: string;
  headers?: object;
  queryParams?: object;
  err?: unknown;
}
```

- `BaseLogParams.module` — **optional** (CommonLoggerService có thể gọi trực tiếp không có module)
- `ClientLogParams.module` / `InterceptorLogParams.module` — **required** (specialized loggers luôn set)
- `err` dùng `unknown` thay `any`
- `ILogLevel` — xóa (dead code)
- `Rid` import từ `./utils/service.i` — path giữ nguyên

### `setLoggerMasking` type narrowing

Changed from `params: any[]` to `params: string[]`. This reflects the actual usage — `MaskingSessionService.setMasking()` already treats items as strings. Consumers passing non-string values should be updated.

---

## Section 4: Pino Configuration

### Dependencies

| Add                             | Remove                 |
| ------------------------------- | ---------------------- |
| `pino` (dependencies)           | `dayjs` (dependencies) |
| `pino-pretty` (devDependencies) |                        |

### Output — Production (JSON)

```json
{
  "level": "info",
  "time": "2026-03-18T10:00:00.000+07:00",
  "messageLevel": "Info",
  "params": { "rid": 1, "sid": 2, "module": "http-client", "method": "GET", "url": "/api/users", "body": "{\"name\":\"John\"}" },
  "userId": "u123",
  "msg": "Send GET /api/users"
}
```

### Output — Dev (pino-pretty)

```
2026-03-18 10:00:00.000  INFO  Send GET /api/users
    messageLevel: "Info"
    filename: "http-client-logger.service.ts"
    line: 22
    params: { rid: 1, sid: 2, module: "http-client", method: "GET", url: "/api/users" }
    userId: "u123"
```

### getFileLine — dev only

`new Error().stack` chỉ chạy khi `NODE_ENV !== "production"`. Production trả `{}` — tránh performance hit.

---

## Section 5: Bug Fixes & Cleanup

1. **`checkLevelLog()`** — thay `console.log()` + `HelperFunctions.getLogLevel()` bằng `pino.isLevelEnabled()`
2. **`verbose()` vs `trace()`** — `verbose()` delegates to `_emit("trace", ...)` (full method, not bind alias)
3. **`ibm-cos`** — confirmed not in current `index.ts` — no action needed
4. **`commonLogger` singleton** — giữ, update cho match constructor mới
5. **Xóa code thừa:** `ICommonWriter`, `ILogLevel`, `_log()`, 6 boolean flags, `dayjs`, `dateFormat`, `logLevel` export, `HelperFunctions.getLogLevel()` (class `HelperFunctions` may be removed entirely if empty)
6. **Xóa `node:path` import** — `getFileLine()` không còn dùng `path.basename()`, thay bằng `component.split(":")[1]` trực tiếp (functionally equivalent)

---

## Section 6: Breaking Changes & Migration

This is a **major version bump** (semver). Breaking changes:

| Change                          | Before                             | After                                  | Migration                                       |
| ------------------------------- | ---------------------------------- | -------------------------------------- | ----------------------------------------------- |
| `writer` property removed       | `commonLogger.writer`              | `commonLogger.pinoLogger`              | Replace `writer` → `pinoLogger`                 |
| `ICommonWriter` removed         | `import { ICommonWriter }`         | N/A                                    | Use `pino.Logger` type directly                 |
| `ILogLevel` removed             | `import { ILogLevel }`             | N/A                                    | Remove import                                   |
| `dateFormat` export removed     | `import { dateFormat }`            | N/A                                    | Use pino timestamp config                       |
| `logLevel` export removed       | `import { logLevel }`              | N/A                                    | Use `process.env.LOG_LEVEL` directly            |
| Output format changed           | String format                      | JSON (production)                      | Update log parsers/Grok rules                   |
| `getFileLine()` signature       | `getFileLine(depth: number)`       | `getFileLine(options: LogOptions)`     | Wrap: `getFileLine({ functionDepth: depth })`   |
| `setLoggerMasking()` param      | `any[]`                            | `string[]`                             | Ensure array contains strings                   |
| `HelperFunctions` class removed | `import { HelperFunctions }`       | N/A                                    | Use `calcProcessingTime()` standalone function  |
| `error()` stackTrace location   | `logParams.stackTrace` (top-level) | `logParams.params.stackTrace` (nested) | Update log parsers if filtering on `stackTrace` |

---

## Section 7: Testing

**No test files exist currently.** All tests must be written from scratch.

### Test plan

1. **CommonLoggerService**
   - Each log level method calls pino with correct level and logParams structure
   - `_emit()` builds correct `messageLevel` string
   - `getFileLine()` returns `{}` when `NODE_ENV=production`
   - `getFileLine()` returns `{ filename, line }` when dev
   - `checkLevelLog()` delegates to `pino.isLevelEnabled()`
   - `verbose()` behaves identically to `trace()`
   - `cutOffString()` truncates strings exceeding maxLength
   - `setLoggerMasking()` delegates to `MaskingSessionService`

2. **Specialized loggers (HttpClient, HttpInterceptor)**
   - `request()` logs with correct module, method, url
   - `success()`/`response()` computes `processingTime` correctly
   - `fail()` conditional logic: `logger.warn` for status < 200 or >= 500, `logger.info` for 2xx-4xx
   - `module` is set once via property, not per-method

3. **MaskingSessionService** — existing behavior preserved
4. **RequestInformationService** — existing behavior preserved
5. **Integration** — `commonLogger` singleton instantiates without error

Coverage target: >= 80% statements, branches, functions, lines.
