import pino from "pino";
import type { Level, Logger as PinoLogger } from "pino";

import { BaseLogParams, LoggerConfigOptions } from "./common-logger.service.i";
import { RequestContextService } from "./request-context/request-context.service";
import { deepRedactByKey } from "./utils/helper-functions";

// ------------------------------------------------------------------------------------------------

export const DEFAULT_REDACT_PATHS: readonly string[] = [
  "headers.authorization",
  "headers.cookie",
  "headers['set-cookie']",
  "headers['proxy-authorization']",
  "headers['x-api-key']",
  "*.headers.authorization",
  "*.headers.cookie",
  "*.headers['set-cookie']",
  "*.headers['proxy-authorization']",
  "*.headers['x-api-key']",
  "*.*.headers.authorization",
  "*.*.headers.cookie",
  "*.*.headers['set-cookie']",
  "*.*.headers['proxy-authorization']",
  "*.*.headers['x-api-key']",
];

export const DEFAULT_REDACT_KEYS: readonly string[] = ["password", "token", "accessToken", "secret", "apiKey"];

const DEFAULT_PRETTY_OPTIONS = {
  colorize: true,
  translateTime: "yyyy-mm-dd HH:MM:ss.l",
  ignore: "pid,hostname",
};

export class CommonLoggerService {
  public readonly pinoLogger: PinoLogger;
  private readonly _isDev: boolean;

  constructor(options: LoggerConfigOptions = {}) {
    this._isDev = process.env.NODE_ENV !== "production";
    this.pinoLogger = this._buildPinoLogger(options);
  }

  private _buildPinoLogger(options: LoggerConfigOptions): PinoLogger {
    const redactKeys = [...DEFAULT_REDACT_KEYS, ...(options.redactKeys ?? [])];
    const redactPaths = [...DEFAULT_REDACT_PATHS, ...(options.redactPaths ?? [])];

    return pino({
      level: options.level || process.env.LOG_LEVEL || "info",
      timestamp: pino.stdTimeFunctions.isoTime,
      redact: { paths: redactPaths, censor: "*****" },
      formatters: {
        log: (obj) => deepRedactByKey(obj, redactKeys),
      },
      ...(this._isDev && {
        transport: {
          target: "pino-pretty",
          options: {
            ...DEFAULT_PRETTY_OPTIONS,
            ...options.prettyPrint,
          },
        },
      }),
    });
  }

  private _serializeErrors(value: unknown): unknown {
    if (value instanceof Error) {
      return { message: value.message, name: value.name, stack: value.stack };
    }
    if (Array.isArray(value)) {
      return value.map((item) => this._serializeErrors(item));
    }
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, this._serializeErrors(v)]));
    }
    return value;
  }

  private _emit(level: Level, msg: string, params: BaseLogParams) {
    const ctx = RequestContextService.getStore();
    const rid = params.rid ?? ctx?.rid;
    const serialized = this._serializeErrors(params) as BaseLogParams;
    const logParams = {
      messageLevel: level.charAt(0).toUpperCase() + level.slice(1),
      ...(rid !== undefined ? { rid } : {}),
      params: serialized,
    };
    this.pinoLogger[level](logParams, msg);
  }

  public info(msg: string, params?: BaseLogParams) {
    this._emit("info", msg, params ?? {});
  }

  public warn(msg: string, params?: BaseLogParams) {
    this._emit("warn", msg, params ?? {});
  }

  public error(msg: string, errOrParams?: Error | string | BaseLogParams, params?: BaseLogParams) {
    let err: { name: string; message: string; stack?: string } | undefined;
    let mergedParams: BaseLogParams = params ?? {};

    if (errOrParams instanceof Error) {
      err = { name: errOrParams.name, message: errOrParams.message, stack: errOrParams.stack };
    } else if (typeof errOrParams === "string") {
      console.warn("[logger] error(msg, stackTrace: string) is deprecated — pass an Error instance instead");
      const synthetic = new Error(errOrParams);
      err = { name: synthetic.name, message: synthetic.message, stack: errOrParams };
    } else if (errOrParams && typeof errOrParams === "object") {
      mergedParams = errOrParams as BaseLogParams;
    }

    const errorParams: BaseLogParams = err ? { ...mergedParams, err } : mergedParams;
    this._emit("error", msg, errorParams);
    if (err?.stack) {
      this._emit("trace", msg, { ...errorParams, stackTrace: err.stack });
    }
  }

  public trace(msg: string, params?: BaseLogParams) {
    this._emit("trace", msg, params ?? {});
  }

  public debug(msg: string, params?: BaseLogParams) {
    this._emit("debug", msg, params ?? {});
  }

  public fatal(msg: string, params?: BaseLogParams) {
    this._emit("fatal", msg, params ?? {});
  }

  public verbose(msg: string, params?: BaseLogParams) {
    this._emit("trace", msg, params ?? {});
  }

  public stringifyForLog(input: unknown): string {
    if (typeof input === "string") return input;
    try {
      return JSON.stringify(input);
    } catch {
      return "[Unserializable payload]";
    }
  }

  public get log() {
    return this.info.bind(this);
  }

  public cutOffString(input: string, maxLength = 1_000_000): string {
    try {
      if (!input || input.length < maxLength) return input;
      return `${input.substring(0, maxLength)} ...`;
    } catch {
      return input;
    }
  }

  public checkLevelLog(level: Level): boolean {
    return this.pinoLogger.isLevelEnabled(level);
  }

  public child(bindings: Record<string, unknown>): PinoLogger {
    return this.pinoLogger.child(bindings);
  }
}

// ------------------------------------------------------------------------------------------------
// Factories

export function createLogger(options: LoggerConfigOptions = {}): CommonLoggerService {
  return new CommonLoggerService(options);
}

let _defaultLogger: CommonLoggerService | undefined;

export function getDefaultLogger(options?: LoggerConfigOptions): CommonLoggerService {
  if (_defaultLogger) {
    if (options && Object.keys(options).length > 0) {
      console.warn("[logger] getDefaultLogger() options ignored — logger already initialized");
    }
    return _defaultLogger;
  }
  _defaultLogger = createLogger(options ?? {});
  return _defaultLogger;
}

/** Test-only: reset the default logger between test runs. */
export function _resetDefaultLoggerForTest(): void {
  _defaultLogger = undefined;
}
