# Logger Pino-first Refactor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refactor the logger library from console.log to pino-first architecture, reducing code repetition, improving performance, and adding type safety.

**Architecture:** Replace `CommonLoggerService`'s self-managed level flags and string formatting with pino native features. Gộp 6 duplicate log methods into one `_emit()`. Specialized loggers extract `module` to class property and use shared `calcProcessingTime()` helper. All params get typed interfaces.

**Tech Stack:** pino, pino-pretty (dev), vitest, TypeScript

**Spec:** `docs/superpowers/specs/2026-03-18-logger-pino-refactor-design.md`

---

## File Structure

### Modified files

| File                                                      | Responsibility                                                                                  |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `lib/common-logger.service.ts`                            | Central logger — replace console with pino, gộp 6 methods → `_emit()`                           |
| `lib/common-logger.service.i.ts`                          | Interfaces — add `BaseLogParams`, `ClientLogParams`, `InterceptorLogParams`; remove `ILogLevel` |
| `lib/http-client/http-client-logger.service.ts`           | HTTP client logger — extract `module`, use `calcProcessingTime()`                               |
| `lib/http-interceptor/http-interceptor-logger.service.ts` | HTTP interceptor logger — extract `module`, use `calcProcessingTime()`                          |
| `lib/utils/helper-functions.ts`                           | Remove `HelperFunctions` class, add standalone `calcProcessingTime()`                           |
| `lib/utils/index.ts`                                      | Verify barrel export still works after `HelperFunctions` removal                                |
| `lib/index.ts`                                            | Verify re-exports compile cleanly after removals                                                |
| `lib/setup-vitest.ts`                                     | Keep as-is (console mocking still useful as safety net)                                         |
| `package.json`                                            | Add `pino`, `pino-pretty`; remove `dayjs`                                                       |
| `vite.config.ts`                                          | Update `rollupOptions.external`: add `pino`, `pino-pretty`; remove `dayjs`                      |

### New files (tests)

| File                                                           | Tests for                                                                                       |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `lib/common-logger.service.spec.ts`                            | `CommonLoggerService` — all log levels, `_emit`, `getFileLine`, `cutOffString`, `checkLevelLog` |
| `lib/http-client/http-client-logger.service.spec.ts`           | `HttpClientLoggerService` — request, success, fail                                              |
| `lib/http-interceptor/http-interceptor-logger.service.spec.ts` | `HttpInterceptorLoggerService` — request, response, fail                                        |
| `lib/masking-session/masking-session.service.spec.ts`          | `MaskingSessionService` — setMasking, getMasking                                                |
| `lib/request-information/request-information.service.spec.ts`  | `RequestInformationService` — get, set, delete, initialize                                      |
| `lib/utils/helper-functions.spec.ts`                           | `calcProcessingTime()`                                                                          |

### Additional breaking changes (discovered during planning)

These must be added to the spec's Section 6 breaking changes table:

- `HelperFunctions` class removed — consumers importing it will break
- `error()` stackTrace moved from top-level `logParams.stackTrace` to nested `logParams.params.stackTrace`

---

## Task 1: Install dependencies and update build config

**Files:**

- Modify: `package.json`
- Modify: `vite.config.ts`

- [ ] **Step 1: Add pino and pino-pretty, remove dayjs**

```bash
yarn add pino && yarn add -D pino-pretty && yarn remove dayjs
```

- [ ] **Step 2: Update `vite.config.ts` rollupOptions.external**

Change line 16 in `vite.config.ts`:

```typescript
// Before:
external: ["axios", "dayjs", "rxjs", "path", "node:path", "reflect-metadata"],

// After:
external: ["axios", "pino", "pino-pretty", "rxjs", "path", "node:path", "reflect-metadata"],
```

- [ ] **Step 3: Verify changes are correct**

Run: `cat vite.config.ts` — confirm `pino` in external, `dayjs` removed.
Run: `cat package.json | grep -E "pino|dayjs"` — confirm pino in dependencies, dayjs gone.

- [ ] **Step 4: Commit**

```bash
git add package.json yarn.lock vite.config.ts
git commit -m "chore: add pino, pino-pretty; remove dayjs; update vite externals"
```

---

## Task 2: Update interfaces and replace HelperFunctions

**Why merged:** Removing `ILogLevel` from interfaces and removing `HelperFunctions` class (which imports `ILogLevel`) must happen together to avoid broken intermediate state.

**Files:**

- Modify: `lib/common-logger.service.i.ts`
- Modify: `lib/utils/helper-functions.ts`
- Create: `lib/utils/helper-functions.spec.ts`

- [ ] **Step 1: Write the failing test for `calcProcessingTime`**

Create `lib/utils/helper-functions.spec.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { calcProcessingTime } from "./helper-functions";

describe("calcProcessingTime", () => {
  it("should return formatted processing time string", () => {
    expect(calcProcessingTime(1000, 1045)).toBe("45ms");
  });

  it("should return 0ms when start equals end", () => {
    expect(calcProcessingTime(500, 500)).toBe("0ms");
  });

  it("should handle large durations", () => {
    expect(calcProcessingTime(0, 123456)).toBe("123456ms");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/utils/helper-functions.spec.ts`
Expected: FAIL — `calcProcessingTime` is not exported.

- [ ] **Step 3: Replace `lib/utils/helper-functions.ts`**

```typescript
export function calcProcessingTime(startTime: number, endTime: number): string {
  return `${endTime - startTime}ms`;
}
```

- [ ] **Step 4: Replace `lib/common-logger.service.i.ts`**

```typescript
import type { Rid } from "./utils/service.i";

export interface LogOptions {
  functionDepth?: number;
}

export interface BaseLogParams {
  rid?: Rid;
  sid?: number;
  module?: string;
  [key: string]: unknown;
}

export interface ClientLogParams extends BaseLogParams {
  module: string;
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

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run lib/utils/helper-functions.spec.ts`
Expected: PASS — all 3 tests green.

- [ ] **Step 6: Verify `lib/utils/index.ts` barrel export**

Check that `lib/utils/index.ts` still exports correctly. Current contents:

```typescript
export * from "./helper-functions";
export * from "./service.i";
```

This will still work because `calcProcessingTime` is exported from `helper-functions.ts`. `HelperFunctions` class is gone — this is an intentional breaking change.

- [ ] **Step 7: Commit**

```bash
git add lib/common-logger.service.i.ts lib/utils/helper-functions.ts lib/utils/helper-functions.spec.ts
git commit -m "refactor: update interfaces, replace HelperFunctions class with calcProcessingTime"
```

---

## Task 3: Refactor `CommonLoggerService` — pino core

This is the largest task. Replace the entire `CommonLoggerService` with pino-first implementation.

**Files:**

- Modify: `lib/common-logger.service.ts`
- Create: `lib/common-logger.service.spec.ts`

- [ ] **Step 1: Write tests for `CommonLoggerService`**

Create `lib/common-logger.service.spec.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from "vitest";
import { CommonLoggerService } from "./common-logger.service";
import { RequestInformationService } from "./request-information";
import { MaskingSessionService } from "./masking-session/masking-session.service";

// Mock pino — must be before any import that uses it
vi.mock("pino", () => {
  const mockLogger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    trace: vi.fn(),
    debug: vi.fn(),
    fatal: vi.fn(),
    isLevelEnabled: vi.fn().mockReturnValue(true),
  };
  const pino = vi.fn(() => mockLogger);
  (pino as any).__mockLogger = mockLogger;
  (pino as any).stdTimeFunctions = { isoTime: vi.fn() };
  return { default: pino };
});

describe("CommonLoggerService", () => {
  let service: CommonLoggerService;
  let mockPinoLogger: any;

  beforeEach(async () => {
    vi.clearAllMocks();
    const pino = await import("pino");
    mockPinoLogger = (pino.default as any).__mockLogger;
    const reqInfoService = new RequestInformationService();
    reqInfoService.initialize();
    const maskingService = new MaskingSessionService();
    service = new CommonLoggerService(reqInfoService, maskingService);
    // Inject mock after construction to avoid pino-pretty transport spawn
    service.pinoLogger = mockPinoLogger;
  });

  describe("log level methods", () => {
    it("info() should call pinoLogger.info with correct logParams", () => {
      const params = { module: "test", rid: 1 };
      service.info("test message", params);
      expect(mockPinoLogger.info).toHaveBeenCalledTimes(1);
      const [logParams, msg] = mockPinoLogger.info.mock.calls[0];
      expect(msg).toBe("test message");
      expect(logParams.messageLevel).toBe("Info");
      expect(logParams.params).toEqual(params);
    });

    it("warn() should call pinoLogger.warn", () => {
      service.warn("warning");
      expect(mockPinoLogger.warn).toHaveBeenCalledTimes(1);
      const [logParams] = mockPinoLogger.warn.mock.calls[0];
      expect(logParams.messageLevel).toBe("Warn");
    });

    it("error() should call pinoLogger.error AND pinoLogger.trace", () => {
      service.error("error msg", "stack trace here", { module: "test" });
      expect(mockPinoLogger.error).toHaveBeenCalledTimes(1);
      expect(mockPinoLogger.trace).toHaveBeenCalledTimes(1);
      const [traceParams] = mockPinoLogger.trace.mock.calls[0];
      expect(traceParams.params.stackTrace).toBe("stack trace here");
    });

    it("trace() should call pinoLogger.trace", () => {
      service.trace("trace msg");
      expect(mockPinoLogger.trace).toHaveBeenCalledTimes(1);
      const [logParams] = mockPinoLogger.trace.mock.calls[0];
      expect(logParams.messageLevel).toBe("Trace");
    });

    it("debug() should call pinoLogger.debug", () => {
      service.debug("debug msg");
      expect(mockPinoLogger.debug).toHaveBeenCalledTimes(1);
      const [logParams] = mockPinoLogger.debug.mock.calls[0];
      expect(logParams.messageLevel).toBe("Debug");
    });

    it("fatal() should call pinoLogger.fatal", () => {
      service.fatal("fatal msg");
      expect(mockPinoLogger.fatal).toHaveBeenCalledTimes(1);
      const [logParams] = mockPinoLogger.fatal.mock.calls[0];
      expect(logParams.messageLevel).toBe("Fatal");
    });

    it("verbose() should behave identically to trace()", () => {
      service.verbose("verbose msg");
      expect(mockPinoLogger.trace).toHaveBeenCalledTimes(1);
      const [logParams] = mockPinoLogger.trace.mock.calls[0];
      expect(logParams.messageLevel).toBe("Trace");
    });
  });

  describe("cutOffString", () => {
    it("should return input unchanged when under maxLength", () => {
      expect(service.cutOffString("short")).toBe("short");
    });

    it("should truncate when exceeding maxLength", () => {
      const result = service.cutOffString("abcdefghij", 5);
      expect(result).toBe("abcde ...");
    });

    it("should handle empty input", () => {
      expect(service.cutOffString("")).toBe("");
    });

    it("should handle null/undefined input gracefully", () => {
      expect(service.cutOffString(null as any)).toBe(null);
    });
  });

  describe("checkLevelLog", () => {
    it("should delegate to pinoLogger.isLevelEnabled", () => {
      service.checkLevelLog("info");
      expect(mockPinoLogger.isLevelEnabled).toHaveBeenCalledWith("info");
    });
  });

  describe("setLoggerMasking", () => {
    it("should delegate to maskingSessionService.setMasking", () => {
      const spy = vi.spyOn(service.maskingSessionService, "setMasking");
      service.setLoggerMasking(["password", "token"]);
      expect(spy).toHaveBeenCalledWith(["password", "token"]);
    });
  });

  describe("userId resolution", () => {
    it("should resolve userId from requestInformationService when rid is provided", () => {
      service.requestInformationService.set({ rid: 1, userId: "user123" });
      service.info("test", { module: "test", rid: 1 });
      const [logParams] = mockPinoLogger.info.mock.calls[0];
      expect(logParams.userId).toBe("user123");
    });

    it("should set userId to undefined when no rid", () => {
      service.info("test", { module: "test" });
      const [logParams] = mockPinoLogger.info.mock.calls[0];
      expect(logParams.userId).toBeUndefined();
    });
  });

  describe("masking", () => {
    it("should mask params via maskingSessionService", () => {
      service.setLoggerMasking(["password"]);
      service.info("test", { module: "test", password: "secret123" });
      const [logParams] = mockPinoLogger.info.mock.calls[0];
      expect(logParams.params.password).toBe("*****");
    });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run lib/common-logger.service.spec.ts`
Expected: FAIL — current code has no `pinoLogger` property, no `_emit`.

- [ ] **Step 3: Rewrite `lib/common-logger.service.ts`**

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

  private _emit(level: Level, msg: string, params: BaseLogParams, options: LogOptions = {}) {
    const logParams = {
      messageLevel: level.charAt(0).toUpperCase() + level.slice(1),
      ...this.getFileLine(options),
      params: this.maskingSessionService.getMasking(params),
      userId: params.rid ? this.requestInformationService.get(params.rid).userId : undefined,
    };
    this.pinoLogger[level](logParams, msg);
  }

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

  public verbose(msg: string, params: BaseLogParams = {} as BaseLogParams, options: LogOptions = {}) {
    this._emit("trace", msg, params, options);
  }

  public get log() {
    return this.info;
  }

  public getFileLine(options: LogOptions = {}): { filename?: string; line?: number } {
    if (!isDev) return {};
    try {
      const splitCount = (options.functionDepth ?? 0) + 4; // +4: Error / getFileLine / _emit / publicMethod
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

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/common-logger.service.spec.ts`
Expected: PASS — all tests green.

- [ ] **Step 5: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: PASS. Both interfaces and CommonLoggerService are now updated together.

- [ ] **Step 6: Verify `lib/index.ts` re-exports**

Run: `npx tsc --noEmit` already covers this. Confirm that `lib/index.ts` compiles — it re-exports from `./common-logger.service` and `./common-logger.service.i`, which no longer export `ICommonWriter`, `ILogLevel`, `dateFormat`, `logLevel`. These are intentional breaking changes.

- [ ] **Step 7: Commit**

```bash
git add lib/common-logger.service.ts lib/common-logger.service.spec.ts
git commit -m "refactor: rewrite CommonLoggerService with pino — gộp 6 methods, remove dayjs/level flags"
```

---

## Task 4: Refactor `HttpClientLoggerService`

**Files:**

- Modify: `lib/http-client/http-client-logger.service.ts`
- Create: `lib/http-client/http-client-logger.service.spec.ts`

- [ ] **Step 1: Write the failing tests**

Create `lib/http-client/http-client-logger.service.spec.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from "vitest";
import { HttpClientLoggerService } from "./http-client-logger.service";
import { CommonLoggerService } from "../common-logger.service";
import { RequestInformationService } from "../request-information";
import { MaskingSessionService } from "../masking-session/masking-session.service";

vi.mock("pino", () => {
  const mockLogger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    trace: vi.fn(),
    debug: vi.fn(),
    fatal: vi.fn(),
    isLevelEnabled: vi.fn().mockReturnValue(true),
  };
  const pino = vi.fn(() => mockLogger);
  (pino as any).__mockLogger = mockLogger;
  (pino as any).stdTimeFunctions = { isoTime: vi.fn() };
  return { default: pino };
});

describe("HttpClientLoggerService", () => {
  let service: HttpClientLoggerService;
  let mockCommonLogger: CommonLoggerService;

  beforeEach(() => {
    mockCommonLogger = new CommonLoggerService(new RequestInformationService(), new MaskingSessionService());
    mockCommonLogger.info = vi.fn();
    mockCommonLogger.warn = vi.fn();
    mockCommonLogger.cutOffString = vi.fn((input: string) => input);
    service = new HttpClientLoggerService(mockCommonLogger);
  });

  describe("request", () => {
    it("should call logger.info with correct module and message", () => {
      service.request({ rid: 1 }, 1, "GET", "/api/users");
      expect(mockCommonLogger.info).toHaveBeenCalledTimes(1);
      const [message, params, options] = (mockCommonLogger.info as any).mock.calls[0];
      expect(message).toBe("Send GET /api/users");
      expect(params.module).toBe("http-client");
      expect(params.method).toBe("GET");
      expect(params.url).toBe("/api/users");
      expect(options).toEqual({ functionDepth: 1 });
    });

    it("should stringify and cutOff body when data provided", () => {
      const data = { name: "John" };
      service.request({ rid: 1 }, 1, "POST", "/api/users", data);
      expect(mockCommonLogger.cutOffString).toHaveBeenCalledWith(JSON.stringify(data));
    });
  });

  describe("success", () => {
    it("should compute processingTime correctly", () => {
      const response = { status: 200, data: { ok: true }, headers: {} } as any;
      service.success({ rid: 1 }, 1, 1000, 1045, "GET", "/api/users", response);
      expect(mockCommonLogger.info).toHaveBeenCalledTimes(1);
      const [message, params] = (mockCommonLogger.info as any).mock.calls[0];
      expect(params.processingTime).toBe("45ms");
      expect(message).toContain("45ms");
      expect(params.module).toBe("http-client");
    });
  });

  describe("fail", () => {
    it("should use logger.warn for status >= 500", () => {
      const err = { status: 500, message: "Internal error" };
      service.fail({ rid: 1 }, 1, 1000, 1100, "GET", "/api/users", err);
      expect(mockCommonLogger.warn).toHaveBeenCalledTimes(1);
      const [message, params] = (mockCommonLogger.warn as any).mock.calls[0];
      expect(params.processingTime).toBe("100ms");
      expect(message).toContain("Error: Internal error");
    });

    it("should use logger.warn for status < 200", () => {
      const err = { status: 100, message: "Continue" };
      service.fail({ rid: 1 }, 1, 1000, 1050, "GET", "/api", err);
      expect(mockCommonLogger.warn).toHaveBeenCalledTimes(1);
    });

    it("should use logger.info for 2xx-4xx status", () => {
      const err = { status: 400, message: "Bad request" };
      service.fail({ rid: 1 }, 1, 1000, 1050, "GET", "/api", err);
      expect(mockCommonLogger.info).toHaveBeenCalledTimes(1);
      expect(mockCommonLogger.warn).not.toHaveBeenCalled();
    });

    it("should default to status 500 when err has no status", () => {
      const err = { message: "Unknown" };
      service.fail({ rid: 1 }, 1, 1000, 1050, "GET", "/api", err);
      expect(mockCommonLogger.warn).toHaveBeenCalledTimes(1);
    });
  });
});
```

- [ ] **Step 2: Run tests to verify current state**

Run: `npx vitest run lib/http-client/http-client-logger.service.spec.ts`
Expected: Tests may partially pass. Refactor in next step ensures `calcProcessingTime` and `this.module` are used.

- [ ] **Step 3: Refactor `lib/http-client/http-client-logger.service.ts`**

```typescript
import { AxiosResponse, AxiosRequestConfig } from "axios";

import { CommonLoggerService } from "../common-logger.service";
import { RequestParams } from "../utils/service.i";
import { calcProcessingTime } from "../utils/helper-functions";

// ----------------------------------------------

export class HttpClientLoggerService {
  private readonly module = "http-client";

  public constructor(public logger: CommonLoggerService) {}

  public request(reqParams: RequestParams, sid: number, method: string, url: string, data?: any, config?: AxiosRequestConfig) {
    const params = {
      ...reqParams,
      sid,
      module: this.module,
      method,
      url,
      body: data ? this.logger.cutOffString(JSON.stringify(data)) : {},
      config,
    };
    const message = `Send ${method} ${url}`;
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public success(
    reqParams: RequestParams,
    sid: number,
    startTime: number,
    endTime: number,
    method: string,
    url: string,
    response: AxiosResponse,
  ) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const params = {
      ...reqParams,
      sid,
      module: this.module,
      method,
      url,
      status: response.status,
      body: this.logger.cutOffString(JSON.stringify(response.data)),
      headers: response.headers,
      processingTime,
    };
    const message = `Receive ${method} ${url} status:${response.status} ${processingTime}`;
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public fail(
    reqParams: RequestParams,
    sid: number,
    startTime: number,
    endTime: number,
    method: string,
    url: string,
    err: any = {},
    data?: any,
  ) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const status = err && err.status ? err.status : err.code ? err.code : err.getStatus ? err.getStatus() : 500;
    const params = {
      ...reqParams,
      sid,
      module: this.module,
      method,
      url,
      status,
      body: data ? this.logger.cutOffString(JSON.stringify(data)) : undefined,
      processingTime,
      err,
    };

    if (status < 200 || 500 <= status) {
      const message = `Receive: ${method} ${url} status:${status} ${processingTime}. Error: ${err?.message}`;
      this.logger.warn(message, params, { functionDepth: 1 });
      return;
    }

    const message = `Receive: ${method} ${url} status:${status} ${processingTime}`;
    this.logger.info(message, params, { functionDepth: 1 });
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/http-client/http-client-logger.service.spec.ts`
Expected: PASS — all tests green.

- [ ] **Step 5: Commit**

```bash
git add lib/http-client/http-client-logger.service.ts lib/http-client/http-client-logger.service.spec.ts
git commit -m "refactor: HttpClientLoggerService — extract module property, use calcProcessingTime"
```

---

## Task 5: Refactor `HttpInterceptorLoggerService`

**Files:**

- Modify: `lib/http-interceptor/http-interceptor-logger.service.ts`
- Create: `lib/http-interceptor/http-interceptor-logger.service.spec.ts`

- [ ] **Step 1: Write the failing tests**

Create `lib/http-interceptor/http-interceptor-logger.service.spec.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from "vitest";
import { HttpInterceptorLoggerService } from "./http-interceptor-logger.service";
import { CommonLoggerService } from "../common-logger.service";
import { RequestInformationService } from "../request-information";
import { MaskingSessionService } from "../masking-session/masking-session.service";

vi.mock("pino", () => {
  const mockLogger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    trace: vi.fn(),
    debug: vi.fn(),
    fatal: vi.fn(),
    isLevelEnabled: vi.fn().mockReturnValue(true),
  };
  const pino = vi.fn(() => mockLogger);
  (pino as any).__mockLogger = mockLogger;
  (pino as any).stdTimeFunctions = { isoTime: vi.fn() };
  return { default: pino };
});

describe("HttpInterceptorLoggerService", () => {
  let service: HttpInterceptorLoggerService;
  let mockCommonLogger: CommonLoggerService;

  beforeEach(() => {
    mockCommonLogger = new CommonLoggerService(new RequestInformationService(), new MaskingSessionService());
    mockCommonLogger.info = vi.fn();
    mockCommonLogger.warn = vi.fn();
    mockCommonLogger.cutOffString = vi.fn((input: string) => input);
    service = new HttpInterceptorLoggerService(mockCommonLogger);
  });

  describe("request", () => {
    it("should call logger.info with correct module and message", () => {
      service.request(1, "GET", "/api/users", {}, {}, {});
      expect(mockCommonLogger.info).toHaveBeenCalledTimes(1);
      const [message, params, options] = (mockCommonLogger.info as any).mock.calls[0];
      expect(message).toBe("Request GET /api/users");
      expect(params.module).toBe("http-interceptor");
      expect(params.rid).toBe(1);
      expect(params.type).toBe("Request");
      expect(options).toEqual({ functionDepth: 1 });
    });

    it("should stringify and cutOff body", () => {
      const body = { data: "test" };
      service.request(1, "POST", "/api", body, {}, {});
      expect(mockCommonLogger.cutOffString).toHaveBeenCalledWith(JSON.stringify(body));
    });
  });

  describe("response", () => {
    it("should compute processingTime correctly", () => {
      service.response(1, 1000, 1200, "GET", "/api/users", 200, {}, {});
      expect(mockCommonLogger.info).toHaveBeenCalledTimes(1);
      const [message, params] = (mockCommonLogger.info as any).mock.calls[0];
      expect(params.processingTime).toBe("200ms");
      expect(params.module).toBe("http-interceptor");
      expect(params.type).toBe("Response");
      expect(message).toContain("200ms");
    });
  });

  describe("fail", () => {
    it("should always use logger.warn", () => {
      const err = { message: "timeout" };
      service.fail(1, 1000, 1300, "GET", "/api", 500, {}, err);
      expect(mockCommonLogger.warn).toHaveBeenCalledTimes(1);
      expect(mockCommonLogger.info).not.toHaveBeenCalled();
      const [message, params] = (mockCommonLogger.warn as any).mock.calls[0];
      expect(params.processingTime).toBe("300ms");
      expect(message).toContain("Error: timeout");
    });
  });
});
```

- [ ] **Step 2: Run tests to verify current state**

Run: `npx vitest run lib/http-interceptor/http-interceptor-logger.service.spec.ts`
Expected: FAIL or partial pass.

- [ ] **Step 3: Refactor `lib/http-interceptor/http-interceptor-logger.service.ts`**

```typescript
import { CommonLoggerService } from "../common-logger.service";
import { calcProcessingTime } from "../utils/helper-functions";
import type { Rid } from "../utils/service.i";

// ----------------------------------------------

export class HttpInterceptorLoggerService {
  private readonly module = "http-interceptor";

  public constructor(public logger: CommonLoggerService) {}

  public request(rid: Rid, method: string, url: string, body: object, headers: object, queryParams: object) {
    const message = `Request ${method} ${url}`;
    const params = {
      module: this.module,
      rid,
      type: "Request" as const,
      method,
      url,
      body: this.logger.cutOffString(JSON.stringify(body)),
      headers,
      queryParams,
    };
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public response(
    rid: Rid,
    startTime: number,
    endTime: number,
    method: string,
    url: string,
    status: number,
    body: object,
    headers: object,
  ) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const message = `Response ${method} ${url} status:${status} ${processingTime}`;
    const params = {
      module: this.module,
      rid,
      type: "Response" as const,
      method,
      url,
      status,
      body: this.logger.cutOffString(JSON.stringify(body)),
      headers,
      processingTime,
    };
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public fail(rid: Rid, startTime: number, endTime: number, method: string, url: string, status: number, headers: object, err: any = {}) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const message = `Response ${method} ${url} status:${status} ${processingTime}. Error: ${err?.message}`;
    const params = {
      module: this.module,
      rid,
      type: "Response" as const,
      method,
      url,
      status,
      headers,
      processingTime,
      err,
    };
    this.logger.warn(message, params, { functionDepth: 1 });
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/http-interceptor/http-interceptor-logger.service.spec.ts`
Expected: PASS — all tests green.

- [ ] **Step 5: Commit**

```bash
git add lib/http-interceptor/http-interceptor-logger.service.ts lib/http-interceptor/http-interceptor-logger.service.spec.ts
git commit -m "refactor: HttpInterceptorLoggerService — extract module property, use calcProcessingTime"
```

---

## Task 6: Tests for existing services (MaskingSession, RequestInformation)

These services are not being modified, but tests are required for coverage >= 80%.

**Files:**

- Create: `lib/masking-session/masking-session.service.spec.ts`
- Create: `lib/request-information/request-information.service.spec.ts`

- [ ] **Step 1: Write `MaskingSessionService` tests**

Create `lib/masking-session/masking-session.service.spec.ts`:

```typescript
import { describe, it, expect, beforeEach } from "vitest";
import { MaskingSessionService } from "./masking-session.service";

describe("MaskingSessionService", () => {
  let service: MaskingSessionService;

  beforeEach(() => {
    service = new MaskingSessionService();
  });

  describe("setMasking", () => {
    it("should store key names for masking", () => {
      service.setMasking(["password", "token"]);
      expect(service.maskingSessionMap).toEqual(["password", "token"]);
    });

    it("should exclude 'body' from masking keys", () => {
      service.setMasking(["password", "body", "token"]);
      expect(service.maskingSessionMap).toEqual(["password", "token"]);
    });

    it("should exclude 'body' case-insensitively", () => {
      service.setMasking(["Body", "BODY", "password"]);
      expect(service.maskingSessionMap).toEqual(["password"]);
    });

    it("should default to empty array", () => {
      service.setMasking();
      expect(service.maskingSessionMap).toEqual([]);
    });
  });

  describe("getMasking", () => {
    it("should return params unchanged when no masking keys set", () => {
      const params = { password: "secret", name: "John" };
      expect(service.getMasking(params)).toEqual(params);
    });

    it("should mask matching keys with *****", () => {
      service.setMasking(["password"]);
      const result = service.getMasking({ password: "secret", name: "John" });
      expect(result.password).toBe("*****");
      expect(result.name).toBe("John");
    });

    it("should return empty object unchanged", () => {
      service.setMasking(["password"]);
      expect(service.getMasking({})).toEqual({});
    });

    it("should return non-object params unchanged", () => {
      expect(service.getMasking("string")).toBe("string");
      expect(service.getMasking(123)).toBe(123);
    });
  });

  describe("isObject", () => {
    it("should return true for objects", () => {
      expect(service.isObject({})).toBe(true);
      expect(service.isObject([])).toBe(true);
    });

    it("should return false for primitives", () => {
      expect(service.isObject("string")).toBe(false);
      expect(service.isObject(123)).toBe(false);
      expect(service.isObject(null)).toBe(false);
    });
  });
});
```

- [ ] **Step 2: Run MaskingSessionService tests**

Run: `npx vitest run lib/masking-session/masking-session.service.spec.ts`
Expected: PASS — testing existing behavior, no code changes.

- [ ] **Step 3: Write `RequestInformationService` tests**

Create `lib/request-information/request-information.service.spec.ts`:

```typescript
import { describe, it, expect, beforeEach } from "vitest";
import { RequestInformationService } from "./request-information.service";

describe("RequestInformationService", () => {
  let service: RequestInformationService;

  beforeEach(() => {
    service = new RequestInformationService();
    service.initialize();
  });

  describe("set and get", () => {
    it("should store and retrieve request info by rid", () => {
      const result = service.set({ rid: 1, userId: "user1", accessToken: "token1" });
      expect(result.rid).toBe(1);
      expect(service.get(1).userId).toBe("user1");
      expect(service.get(1).accessToken).toBe("token1");
    });

    it("should auto-generate rid when not provided", () => {
      const result = service.set({ userId: "user2" });
      expect(result.rid).toBeGreaterThan(0);
      expect(service.get(result.rid).userId).toBe("user2");
    });

    it("should support ridPrefix for string rids", () => {
      const result = service.set({ ridPrefix: "REQ-", userId: "user3" });
      expect(String(result.rid)).toMatch(/^REQ-/);
    });
  });

  describe("get with unknown rid", () => {
    it("should return default object with just rid", () => {
      const result = service.get(999);
      expect(result).toEqual({ rid: 999 });
    });
  });

  describe("delete", () => {
    it("should remove entry from ridMap", () => {
      service.set({ rid: 5, userId: "user5" });
      service.delete(5);
      expect(service.get(5)).toEqual({ rid: 5 });
    });
  });

  describe("initialize", () => {
    it("should reset cyclic counter and ridMap", () => {
      service.set({ rid: 1, userId: "user1" });
      service.initialize();
      expect(service.get(1)).toEqual({ rid: 1 });
    });

    it("should populate from initial list", () => {
      service.initialize(0, [{ rid: 10, userId: "pre-loaded" }]);
      expect(service.get(10).userId).toBe("pre-loaded");
    });
  });

  describe("cyclic counter", () => {
    it("should reset to 1 when reaching 100000000", () => {
      service.initialize(99999998);
      const result1 = service.set({ userId: "a" });
      expect(result1.rid).toBe(99999999);
      const result2 = service.set({ userId: "b" });
      expect(result2.rid).toBe(1);
    });
  });
});
```

- [ ] **Step 4: Run RequestInformationService tests**

Run: `npx vitest run lib/request-information/request-information.service.spec.ts`
Expected: PASS — testing existing behavior.

- [ ] **Step 5: Commit**

```bash
git add lib/masking-session/masking-session.service.spec.ts lib/request-information/request-information.service.spec.ts
git commit -m "test: add tests for MaskingSessionService and RequestInformationService"
```

---

## Task 7: Update spec breaking changes

The planning process discovered 2 additional breaking changes not in the spec. Update the spec document.

**Files:**

- Modify: `docs/superpowers/specs/2026-03-18-logger-pino-refactor-design.md`

- [ ] **Step 1: Add to Section 6 breaking changes table**

Add these rows to the table in the spec:

| Change                          | Before                             | After                                  | Migration                                       |
| ------------------------------- | ---------------------------------- | -------------------------------------- | ----------------------------------------------- |
| `HelperFunctions` class removed | `import { HelperFunctions }`       | N/A                                    | Use `calcProcessingTime()` standalone function  |
| `error()` stackTrace location   | `logParams.stackTrace` (top-level) | `logParams.params.stackTrace` (nested) | Update log parsers if filtering on `stackTrace` |

- [ ] **Step 2: Commit**

```bash
git add docs/superpowers/specs/2026-03-18-logger-pino-refactor-design.md
git commit -m "docs: add discovered breaking changes to spec"
```

---

## Task 8: Full test suite and coverage check

**Files:** No new files — run all tests together.

- [ ] **Step 1: Run full test suite**

Run: `npx vitest run`
Expected: All tests PASS.

- [ ] **Step 2: Run coverage**

Run: `npx vitest run --coverage`
Expected: Coverage >= 80% for statements, branches, functions, lines. If any threshold fails, identify uncovered lines and add targeted tests.

- [ ] **Step 3: Fix coverage gaps if any**

If coverage is below 80%, add tests for uncovered branches/lines. Common gaps:

- `error()` method's double `_emit` call
- `cutOffString` edge cases
- `getFileLine` catch branch
- `getFileLine` stack depth offset (+4 due to `_emit` intermediary)

- [ ] **Step 4: Verify build**

Run: `yarn build`
Expected: Build succeeds with no errors. Vite should correctly externalize `pino` and `pino-pretty`.

- [ ] **Step 5: Run lint**

Run: `yarn lint`
Expected: No lint errors. If any, fix with `yarn lint:fix`.

- [ ] **Step 6: Commit any coverage/lint fixes**

```bash
git add -A
git commit -m "test: ensure full coverage >= 80% and lint clean"
```

---

## Task 9: Final verification

- [ ] **Step 1: Run full release pipeline**

Run: `yarn build && npx vitest run --coverage && yarn lint`
Expected: All green — build, tests, coverage, lint.

- [ ] **Step 2: Review breaking changes**

Verify these exports no longer exist (breaking changes documented in spec Section 6):

- `ICommonWriter` — removed
- `ILogLevel` — removed
- `HelperFunctions` — removed
- `dateFormat` — removed
- `logLevel` — removed
- `writer` property — replaced by `pinoLogger`

- [ ] **Step 3: Commit final state**

If any changes were made during verification:

```bash
git add -A
git commit -m "chore: final verification — all tests pass, build clean"
```
