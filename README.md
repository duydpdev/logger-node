# @duydpdev/logger

[![npm](https://img.shields.io/npm/v/@duydpdev/logger.svg)](https://www.npmjs.com/package/@duydpdev/logger)
[![license](https://img.shields.io/npm/l/@duydpdev/logger.svg)](./LICENSE)

Pino-backed TypeScript logger for Node.js services with AsyncLocalStorage request context, native redaction, and specialized loggers for HTTP / RabbitMQ.

> ⚠️ v1.0 is **breaking** vs. pre-1.0. See [Migration Guide](#migration-from-pre-10).

## Install

```bash
npm install @duydpdev/logger
# or
yarn add @duydpdev/logger
```

Peer requirements: Node 20.10+.

## Quick Start

```ts
import { createLogger, RequestContextService } from "@duydpdev/logger";

const logger = createLogger({
  level: "info",
  redactKeys: ["cardNumber"], // recursive, depth-agnostic
  redactPaths: ["body.ssn"], // pino JSONPath (single-level wildcard)
});

RequestContextService.run({ rid: RequestContextService.generateRid(), userId: "u1" }, () => {
  logger.info("processing order", { orderId: 42 });
});
```

Output (pino structured JSON):

```json
{
  "level": 30,
  "time": "2026-05-16T17:00:00.000Z",
  "rid": "…uuid…",
  "module": "…",
  "messageLevel": "Info",
  "params": { "orderId": 42 },
  "msg": "processing order"
}
```

## Configuration

`createLogger(options)` accepts:

| Option        | Type                                                 | Description                                                                                                  |
| ------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `level`       | `"trace"\|"debug"\|"info"\|"warn"\|"error"\|"fatal"` | Override log level. Otherwise read from `LOG_LEVEL` env var (default `info`).                                |
| `redactPaths` | `string[]`                                           | Pino JSONPath redaction paths (e.g. `"body.cardNumber"`, `"*.headers.authorization"`). Merged with defaults. |
| `redactKeys`  | `string[]`                                           | Key names redacted recursively at any depth, case-insensitive. Merged with defaults.                         |
| `prettyPrint` | `PrettyPrintOptions`                                 | Pino-pretty options (dev mode only).                                                                         |

### Default redaction

Always redacted (no opt-out):

- **Keys (any depth):** `password`, `token`, `accessToken`, `secret`, `apiKey`
- **Paths:** `headers.authorization`, `headers.cookie`, `headers['set-cookie']`, `headers['proxy-authorization']`, `headers['x-api-key']` — at depths 1, 2, 3

Caller-supplied `redactKeys`/`redactPaths` are **added**, not replaced.

## Default vs. on-demand logger

```ts
import { createLogger, getDefaultLogger } from "@duydpdev/logger";

// (a) Explicit, per-instance
const logger = createLogger({ redactKeys: ["pin"] });

// (b) Process-singleton, first-call-wins
const shared = getDefaultLogger({ redactKeys: ["pin"] });
// subsequent calls ignore opts (with console.warn)
getDefaultLogger({ redactKeys: ["other"] });
```

## Request context

`RequestContextService` uses `AsyncLocalStorage` so a request's `rid` and `userId` propagate through async boundaries automatically.

```ts
import { RequestContextService } from "@duydpdev/logger";

app.use((req, res, next) => {
  RequestContextService.run({ rid: RequestContextService.generateRid(), userId: req.user?.id }, () => next());
});
```

`logger.info()` auto-attaches `rid` from context when no explicit rid is passed. **`userId` is NOT auto-injected** — caller passes via params if desired.

For queue/event consumers, wrap each message handler in `run()`:

```ts
queue.on("message", (msg) => {
  RequestContextService.run({ rid: msg.headers["x-rid"], userId: msg.headers["x-user"] }, () => {
    processMessage(msg);
  });
});
```

## Specialized loggers

| Class                              | Purpose               | Methods                       |
| ---------------------------------- | --------------------- | ----------------------------- |
| `HttpClientLoggerService`          | Outbound HTTP (axios) | `request`, `success`, `fail`  |
| `HttpInterceptorLoggerService`     | Inbound HTTP          | `request`, `response`, `fail` |
| `RabbitMQClientLoggerService`      | RabbitMQ publish      | `publish`                     |
| `RabbitMQInterceptorLoggerService` | RabbitMQ consume      | `request`, `response`, `fail` |

Each constructs a pino child logger bound with `{ module: "<name>" }`. URLs in `msg` are scrubbed of query string (full URL retained in structured `params.url`).

```ts
const httpLog = new HttpClientLoggerService(logger);
httpLog.request({ reqParams: { rid: "x" }, sid: 1, method: "GET", url: "/api/users?token=abc" });
// msg: "Send GET /api/users"
// params.url: "/api/users?token=abc" — token redacted by JSONPath if path configured
```

## `@UseLogger` decorator

Wraps every class method with enter/exit/error logs.

```ts
import { UseLogger } from "@duydpdev/logger";

@UseLogger({ module: "orders", exclude: ["internalHelper"] })
class OrderService {
  async place(order: Order) {
    // …
  }
}
```

Logs:

- `place call.` (on entry, with stringified args truncated to 1KB)
- `place done. {N}ms` (on success)
- `place failed. {N}ms {errMsg}` (on throw / reject)

Args are stringified through pino + redact, so secrets in arguments still get masked.

## Log levels

Set via `LOG_LEVEL` env var or `level` option: `trace | debug | info | warn | error | fatal`.

```bash
LOG_LEVEL=debug node app.js
```

## Framework integration

### Express

End-to-end recipe: request context middleware + inbound interceptor + outbound axios client + `@UseLogger` on a service.

**1. Bootstrap the singleton + context middleware** (`src/logger.ts`):

```ts
import { createLogger, getDefaultLogger, RequestContextService } from "@duydpdev/logger";

// Materialize once at startup so `getDefaultLogger()` (used by @UseLogger) returns this instance.
export const logger = getDefaultLogger({
  level: process.env.LOG_LEVEL ?? "info",
  redactKeys: ["cardNumber", "pin"],
  redactPaths: ["body.ssn", "headers['x-internal-token']"],
});

// Or, if you prefer an explicit instance:
// export const logger = createLogger({ /* … */ });
```

**2. Per-request middleware** (`src/middleware/request-context.ts`):

```ts
import type { Request, Response, NextFunction } from "express";
import { RequestContextService } from "@duydpdev/logger";

export function requestContextMiddleware(req: Request, _res: Response, next: NextFunction) {
  const rid = (req.headers["x-request-id"] as string | undefined) ?? RequestContextService.generateRid();
  RequestContextService.run({ rid, userId: (req as any).user?.id }, () => next());
}
```

**3. Inbound HTTP interceptor** (`src/middleware/http-interceptor.ts`):

```ts
import type { Request, Response, NextFunction } from "express";
import { HttpInterceptorLoggerService, RequestContextService } from "@duydpdev/logger";
import { logger } from "../logger";

const httpInterceptorLog = new HttpInterceptorLoggerService(logger);

export function httpInterceptorMiddleware(req: Request, res: Response, next: NextFunction) {
  const rid = RequestContextService.getRid() ?? RequestContextService.generateRid();
  const startTime = Date.now();

  httpInterceptorLog.request({
    rid,
    method: req.method,
    url: req.originalUrl,
    body: req.body,
    headers: req.headers,
    queryParams: req.query as object,
  });

  res.on("finish", () => {
    const payload = {
      rid,
      startTime,
      endTime: Date.now(),
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      headers: res.getHeaders(),
    };

    if (res.statusCode >= 400) {
      httpInterceptorLog.fail({ ...payload, err: res.locals.error });
    } else {
      httpInterceptorLog.response({ ...payload, body: res.locals.body });
    }
  });

  next();
}
```

**4. Wire it up** (`src/app.ts`):

```ts
import express from "express";
import { requestContextMiddleware } from "./middleware/request-context";
import { httpInterceptorMiddleware } from "./middleware/http-interceptor";

const app = express();
app.use(express.json());
app.use(requestContextMiddleware); // MUST be before interceptor — provides rid
app.use(httpInterceptorMiddleware);

app.get("/orders/:id", async (req, res) => {
  const order = await orderService.findOne(req.params.id);
  res.locals.body = order;
  res.json(order);
});

app.listen(3000);
```

**5. Outbound axios client** (`src/clients/payment-client.ts`):

```ts
import axios from "axios";
import { HttpClientLoggerService, RequestContextService } from "@duydpdev/logger";
import { logger } from "../logger";

const httpClientLog = new HttpClientLoggerService(logger);
const axiosClient = axios.create({ baseURL: "https://api.payment.example" });

let sidCounter = 0;

axiosClient.interceptors.request.use((config) => {
  (config as any).meta = { sid: ++sidCounter, startTime: Date.now() };
  httpClientLog.request({
    reqParams: { rid: RequestContextService.getRid() },
    sid: (config as any).meta.sid,
    method: config.method?.toUpperCase() ?? "GET",
    url: config.url ?? "",
    data: config.data,
    config,
  });
  return config;
});

axiosClient.interceptors.response.use(
  (response) => {
    const { sid, startTime } = (response.config as any).meta;
    httpClientLog.success({
      reqParams: { rid: RequestContextService.getRid() },
      sid,
      startTime,
      endTime: Date.now(),
      method: response.config.method?.toUpperCase() ?? "GET",
      url: response.config.url ?? "",
      response,
    });
    return response;
  },
  (err) => {
    const { sid, startTime } = (err.config as any).meta;
    httpClientLog.fail({
      reqParams: { rid: RequestContextService.getRid() },
      sid,
      startTime,
      endTime: Date.now(),
      method: err.config.method?.toUpperCase() ?? "GET",
      url: err.config.url ?? "",
      err,
      data: err.config.data,
    });
    return Promise.reject(err);
  },
);

export { axiosClient };
```

**6. `@UseLogger` on a service** (`src/services/order-service.ts`):

```ts
import { UseLogger } from "@duydpdev/logger";

@UseLogger({ module: "order-service" })
export class OrderService {
  async findOne(id: string) {
    // Auto-logged: "findOne call." → "findOne done. 12ms"
    // rid auto-pulled from RequestContextService.
    return await db.orders.findById(id);
  }
}

export const orderService = new OrderService();
```

---

### NestJS

NestJS has a richer DI/middleware/interceptor surface — recipe below uses idiomatic Nest primitives.

**1. Logger module** (`src/logger/logger.module.ts`):

```ts
import { Global, Module } from "@nestjs/common";
import { CommonLoggerService, createLogger } from "@duydpdev/logger";

@Global()
@Module({
  providers: [
    {
      provide: CommonLoggerService,
      useFactory: () =>
        createLogger({
          level: process.env.LOG_LEVEL ?? "info",
          redactKeys: ["cardNumber", "pin"],
          redactPaths: ["body.ssn"],
        }),
    },
  ],
  exports: [CommonLoggerService],
})
export class LoggerModule {}
```

> If you also use `@UseLogger`, call `getDefaultLogger(opts)` in the factory (or in `main.ts` bootstrap) so the decorator picks up the same instance.

**2. Request-context middleware** (`src/logger/request-context.middleware.ts`):

```ts
import type { NestMiddleware } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import type { Request, Response, NextFunction } from "express";
import { RequestContextService } from "@duydpdev/logger";

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction) {
    const rid = (req.headers["x-request-id"] as string | undefined) ?? RequestContextService.generateRid();
    RequestContextService.run({ rid, userId: (req as any).user?.id }, () => next());
  }
}
```

Register globally in `AppModule`:

```ts
import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { LoggerModule } from "./logger/logger.module";
import { RequestContextMiddleware } from "./logger/request-context.middleware";

@Module({
  imports: [LoggerModule /* …other modules */],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestContextMiddleware).forRoutes("*");
  }
}
```

**3. Inbound HTTP interceptor** (`src/logger/http-logger.interceptor.ts`):

```ts
import type { CallHandler, ExecutionContext, NestInterceptor } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import type { Observable } from "rxjs";
import { tap, catchError } from "rxjs/operators";
import { throwError } from "rxjs";
import { CommonLoggerService, HttpInterceptorLoggerService, RequestContextService } from "@duydpdev/logger";

@Injectable()
export class HttpLoggerInterceptor implements NestInterceptor {
  private readonly log: HttpInterceptorLoggerService;

  constructor(logger: CommonLoggerService) {
    this.log = new HttpInterceptorLoggerService(logger);
  }

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = ctx.switchToHttp();
    const req = http.getRequest();
    const res = http.getResponse();
    const rid = RequestContextService.getRid() ?? RequestContextService.generateRid();
    const startTime = Date.now();

    this.log.request({
      rid,
      method: req.method,
      url: req.originalUrl,
      body: req.body,
      headers: req.headers,
      queryParams: req.query,
    });

    return next.handle().pipe(
      tap((body) =>
        this.log.response({
          rid,
          startTime,
          endTime: Date.now(),
          method: req.method,
          url: req.originalUrl,
          status: res.statusCode,
          body,
          headers: res.getHeaders(),
        }),
      ),
      catchError((err) => {
        this.log.fail({
          rid,
          startTime,
          endTime: Date.now(),
          method: req.method,
          url: req.originalUrl,
          status: err?.status ?? 500,
          headers: res.getHeaders(),
          err,
        });
        return throwError(() => err);
      }),
    );
  }
}
```

Register globally in `main.ts`:

```ts
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { CommonLoggerService } from "@duydpdev/logger";
import { HttpLoggerInterceptor } from "./logger/http-logger.interceptor";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = app.get(CommonLoggerService);
  app.useGlobalInterceptors(new HttpLoggerInterceptor(logger));
  await app.listen(3000);
}
bootstrap();
```

**4. Outbound HTTP — `HttpModule` axios interceptors** (`src/clients/payment.module.ts`):

```ts
import { HttpModule } from "@nestjs/axios";
import { Module, OnModuleInit } from "@nestjs/common";
import { HttpService } from "@nestjs/axios";
import { CommonLoggerService, HttpClientLoggerService, RequestContextService } from "@duydpdev/logger";

@Module({
  imports: [HttpModule.register({ baseURL: "https://api.payment.example" })],
  exports: [HttpModule],
})
export class PaymentModule implements OnModuleInit {
  private sid = 0;

  constructor(
    private readonly httpService: HttpService,
    private readonly logger: CommonLoggerService,
  ) {}

  onModuleInit() {
    const log = new HttpClientLoggerService(this.logger);
    const axios = this.httpService.axiosRef;

    axios.interceptors.request.use((config) => {
      (config as any).meta = { sid: ++this.sid, startTime: Date.now() };
      log.request({
        reqParams: { rid: RequestContextService.getRid() },
        sid: (config as any).meta.sid,
        method: config.method?.toUpperCase() ?? "GET",
        url: config.url ?? "",
        data: config.data,
        config,
      });
      return config;
    });

    axios.interceptors.response.use(
      (response) => {
        const { sid, startTime } = (response.config as any).meta;
        log.success({
          reqParams: { rid: RequestContextService.getRid() },
          sid,
          startTime,
          endTime: Date.now(),
          method: response.config.method?.toUpperCase() ?? "GET",
          url: response.config.url ?? "",
          response,
        });
        return response;
      },
      (err) => {
        const { sid, startTime } = (err.config as any).meta;
        log.fail({
          reqParams: { rid: RequestContextService.getRid() },
          sid,
          startTime,
          endTime: Date.now(),
          method: err.config.method?.toUpperCase() ?? "GET",
          url: err.config.url ?? "",
          err,
          data: err.config.data,
        });
        return Promise.reject(err);
      },
    );
  }
}
```

**5. RabbitMQ — publish + consume** (`src/messaging/order-events.service.ts`):

```ts
import { Injectable } from "@nestjs/common";
import { EventPattern, Payload, Ctx, RmqContext } from "@nestjs/microservices";
import {
  CommonLoggerService,
  RabbitMQClientLoggerService,
  RabbitMQInterceptorLoggerService,
  RequestContextService,
} from "@duydpdev/logger";

@Injectable()
export class OrderEventsService {
  private readonly publishLog: RabbitMQClientLoggerService;
  private readonly consumeLog: RabbitMQInterceptorLoggerService;

  constructor(logger: CommonLoggerService) {
    this.publishLog = new RabbitMQClientLoggerService(logger);
    this.consumeLog = new RabbitMQInterceptorLoggerService(logger);
  }

  publishOrderCreated(payload: { orderId: string; total: number }) {
    this.publishLog.publish({
      exchange: "orders.exchange",
      routingKey: "order.created",
      eventName: "OrderCreated",
      payload,
    });
    // …amqplib.publish(...)
  }

  @EventPattern("order.created")
  async handleOrderCreated(@Payload() payload: unknown, @Ctx() ctx: RmqContext) {
    const rid = (ctx.getMessage().properties.headers?.["x-request-id"] as string) ?? RequestContextService.generateRid();

    await RequestContextService.run({ rid }, async () => {
      const startTime = Date.now();
      this.consumeLog.request({ rid, queue: "orders.created.queue", eventName: "OrderCreated", payload });

      try {
        await this.process(payload);
        this.consumeLog.response({ rid, queue: "orders.created.queue", eventName: "OrderCreated", startTime, endTime: Date.now() });
      } catch (err) {
        this.consumeLog.fail({ rid, queue: "orders.created.queue", eventName: "OrderCreated", startTime, endTime: Date.now(), err });
        throw err;
      }
    });
  }

  private async process(_payload: unknown) {
    // …business logic
  }
}
```

**6. `@UseLogger` on a Nest service**:

```ts
import { Injectable } from "@nestjs/common";
import { UseLogger } from "@duydpdev/logger";

@Injectable()
@UseLogger({ module: "order-service", exclude: ["onModuleInit"] })
export class OrderService {
  async findOne(id: string) {
    return await this.repo.findOne(id);
  }
}
```

> `@UseLogger` resolves the logger via `getDefaultLogger()` at call-time. Make sure `getDefaultLogger(opts)` is called once during bootstrap (or pass `{ logger }` explicitly to the decorator) so the decorator and DI-provided logger share the same instance.

### Pattern recap (both frameworks)

1. **Materialize logger once** at startup — DI provider (Nest) or module-level singleton (Express).
2. **Run every request in `RequestContextService.run()`** so `rid` propagates to all downstream calls.
3. **Wrap inbound** with `HttpInterceptorLoggerService` (or `RabbitMQInterceptorLoggerService` for queue consumers).
4. **Wrap outbound** with `HttpClientLoggerService` via axios interceptors / `RabbitMQClientLoggerService` before publish.
5. **`@UseLogger`** on business services for auto enter/exit/error logs.

## Migration from pre-1.0

### Masking

```diff
- import { commonLogger } from "@duydpdev/logger";
- commonLogger.setLoggerMasking(["password", "token"]);
+ import { createLogger } from "@duydpdev/logger";
+ const logger = createLogger({
+   redactKeys: ["password", "token"],          // recursive
+   redactPaths: ["*.body.cardNumber"],         // pino JSONPath
+ });
```

`redactPaths` is **single-level wildcard** (pino limitation). For depth-agnostic semantics, use `redactKeys`. Both are merged with sensible defaults — don't re-list `password`/`token`.

### Singleton → factory

```diff
- import { commonLogger } from "@duydpdev/logger";
+ import { createLogger, getDefaultLogger } from "@duydpdev/logger";
+ const logger = createLogger({ /* opts */ });
```

No `configure()` method — pass everything at construction. To reconfigure, create a new instance.

### `RequestInformationService` removed

```diff
- new RequestInformationService().set({ rid, userId, accessToken });
+ RequestContextService.run({ rid, userId }, () => /* … */);
```

`accessToken` is **not** supported on RequestContext (leak risk). If logging access tokens at all, pass them through `params` and trust redact to mask.

### `error()` signature

```diff
- logger.error("op failed", err.stack as string, params);
+ logger.error("op failed", err, params);        // Error instance preferred
+ logger.error("op failed", "stack string", params); // still works in DEV.5 with deprecation warn — removed in v1.1
```

### `functionDepth` removed

```diff
- logger.info(msg, params, { functionDepth: 1 });
+ logger.info(msg, params);
```

No more `filename`/`line` fields in log output.

### `Rid` type

`Rid = string | number` in DEV.5 (deprecation warn on number) → `Rid = string` in 1.0. Migrate:

- DB columns: `BIGINT` rid → `VARCHAR(36)` or PG `UUID`
- Use `RequestContextService.generateRid()` to produce RFC4122 UUID strings

### Log JSON shape (observability impact)

- `module` moved from `params.module` (nested) → **top-level field** (sibling of `level`/`time`/`msg`). Update Loki/Splunk/Datadog queries:
  ```diff
  - .params.module = "http-client"
  + .module = "http-client"
  ```
- `params.body` was a stringified JSON; now passed as **raw object**. Downstream parsers expecting `body: "{...}"` strings must switch to `body: {...}`.

### `MaskingSessionService` deleted

Any direct import breaks. Migration: use `redactKeys` / `redactPaths` via `createLogger()`.

## License

MIT
