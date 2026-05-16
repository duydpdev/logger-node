# Codebase Summary

## Tree

```
lib/
├── common-logger.service.ts          # Core pino wrapper + factories
├── common-logger.service.i.ts        # LogOptions, LoggerConfigOptions, BaseLogParams
├── common-logger.service.spec.ts
├── integration.spec.ts               # End-to-end smoke (DEV.5 → 1.0 gate)
├── setup-vitest.ts                   # Silences console in tests
├── index.ts                          # Public barrel
│
├── http-client/
│   ├── http-client-logger.service.ts
│   ├── http-client-logger.service.spec.ts
│   └── index.ts
│
├── http-interceptor/
│   ├── http-interceptor-logger.service.ts
│   ├── http-interceptor-logger.service.spec.ts
│   └── index.ts
│
├── rabbitmq-client/
│   ├── rabbitmq-client-logger.service.ts
│   ├── rabbitmq-client-logger.service.spec.ts
│   └── index.ts
│
├── rabbitmq-interceptor/
│   ├── rabbitmq-interceptor-logger.service.ts
│   ├── rabbitmq-interceptor-logger.service.spec.ts
│   └── index.ts
│
├── request-context/
│   ├── request-context.service.ts        # AsyncLocalStorage wrapper
│   ├── request-context.service.i.ts      # { rid, userId? }
│   ├── request-context.service.spec.ts
│   └── index.ts
│
├── use-logger/
│   ├── use-logger.decorator.ts           # @UseLogger class decorator
│   ├── use-logger.decorator.spec.ts
│   ├── use-logger.i.ts                   # UseLoggerOptions
│   └── index.ts
│
└── utils/
    ├── helper-functions.ts               # generateRid, getErrorMessage, stripUrlQuery,
    │                                     # stripControlChars, deepRedactByKey, calcProcessingTime
    ├── helper-functions.spec.ts
    ├── service.i.ts                      # Rid, RequestParams, ServiceParams
    └── index.ts
```

## Public surface

Exports from `@duydpdev/logger`:

### Core

- `CommonLoggerService` — class
- `createLogger(opts?)` — factory
- `getDefaultLogger(opts?)` — first-call-wins singleton
- `_resetDefaultLoggerForTest()` — test helper
- `DEFAULT_REDACT_PATHS` / `DEFAULT_REDACT_KEYS` — readonly arrays
- `LoggerConfigOptions`, `BaseLogParams`, `ClientLogParams`, `InterceptorLogParams`, `LogOptions`, `PrettyPrintOptions`

### Request context

- `RequestContextService` — static class (`run`, `getStore`, `getRid`, `getUserId`, `generateRid`)
- `RequestContext` — interface

### Specialized loggers

- `HttpClientLoggerService` + input types
- `HttpInterceptorLoggerService` + input types
- `RabbitMQClientLoggerService` + input types
- `RabbitMQInterceptorLoggerService` + input types

### Decorator

- `UseLogger(opts?)` — class decorator
- `UseLoggerOptions` — interface

### Utilities

- `calcProcessingTime`, `generateRid`, `getErrorMessage`, `stripUrlQuery`, `stripControlChars`, `deepRedactByKey`
- `Rid` — string | number (DEV.5 bridge; narrows to `string` in 1.0)
- `RequestParams`, `ServiceParams`

## Test layout

| Spec                             | Subject                                                             |
| -------------------------------- | ------------------------------------------------------------------- |
| `common-logger.service.spec.ts`  | Core methods, error() signature, redact factory, child(), factories |
| `integration.spec.ts`            | Public-surface smoke: lazy init, redact, RequestContext, error()    |
| `http-client/*.spec.ts`          | request/success/fail; URL strip; raw body; 4xx warn                 |
| `http-interceptor/*.spec.ts`     | request/response/fail; URL strip; raw body                          |
| `rabbitmq-client/*.spec.ts`      | publish: raw payload                                                |
| `rabbitmq-interceptor/*.spec.ts` | request/response/fail                                               |
| `request-context/*.spec.ts`      | run/getStore/getRid/getUserId; numeric-Rid deprecation; generateRid |
| `use-logger/*.spec.ts`           | sync/async, static, exclude, module, rid, args, injected logger     |
| `utils/helper-functions.spec.ts` | All helpers including `deepRedactByKey`                             |

Coverage thresholds (vitest.config.ts): statements / branches / functions / lines ≥ 80%.

## Commands

| Command              | Purpose                                             |
| -------------------- | --------------------------------------------------- |
| `yarn build`         | tsc check + vite library bundle (ESM + CJS + .d.ts) |
| `yarn test`          | vitest run                                          |
| `yarn test:watch`    | vitest watch mode                                   |
| `yarn test:coverage` | vitest with v8 coverage report                      |
| `yarn lint`          | eslint check                                        |
| `yarn lint:fix`      | eslint --fix                                        |
| `yarn prettier:fix`  | prettier --write                                    |
| `yarn release`       | semantic-release                                    |
