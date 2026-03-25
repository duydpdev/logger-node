import pino from "pino";
import type { Level } from "pino";

import { LogOptions, BaseLogParams, LoggerConfigOptions } from "./common-logger.service.i";
import { RequestInformationService } from "./request-information";
import { MaskingSessionService } from "./masking-session/masking-session.service";

// ------------------------------------------------------------------------------------------------

const isDev = process.env.NODE_ENV !== "production";

export class CommonLoggerService {
  public pinoLogger: pino.Logger;

  private static readonly DEFAULT_PRETTY_OPTIONS = {
    colorize: true,
    translateTime: "yyyy-mm-dd HH:MM:ss.l",
    ignore: "pid,hostname",
  };

  constructor(
    public requestInformationService: RequestInformationService,
    public maskingSessionService: MaskingSessionService,
  ) {
    this.pinoLogger = this._buildPinoLogger();
  }

  public configure(options: LoggerConfigOptions): void {
    this.pinoLogger = this._buildPinoLogger(options);
  }

  private _buildPinoLogger(options: LoggerConfigOptions = {}): pino.Logger {
    return pino({
      level: process.env.LOG_LEVEL || "info",
      timestamp: pino.stdTimeFunctions.isoTime,
      ...(isDev && {
        transport: {
          target: "pino-pretty",
          options: {
            ...CommonLoggerService.DEFAULT_PRETTY_OPTIONS,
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

  private _emit(level: Level, msg: string, params: BaseLogParams, options: LogOptions = {}) {
    const serialized = this._serializeErrors(params) as BaseLogParams;
    const logParams = {
      messageLevel: level.charAt(0).toUpperCase() + level.slice(1),
      ...this.getFileLine(options),
      params: this.maskingSessionService.getMasking(serialized),
      userId: params.rid ? this.requestInformationService.get(params.rid).userId : undefined,
    };
    this.pinoLogger[level](logParams, msg);
  }

  public info(msg: string, params?: BaseLogParams, options: LogOptions = {}) {
    const safeParams = params ?? {};
    this._emit("info", msg, safeParams, options);
  }

  public warn(msg: string, params?: BaseLogParams, options: LogOptions = {}) {
    const safeParams = params ?? {};
    this._emit("warn", msg, safeParams, options);
  }

  public error(msg: string, stackTrace?: string, params?: BaseLogParams, options: LogOptions = {}) {
    const safeParams = params ?? {};
    this._emit("error", msg, safeParams, options);
    this._emit("trace", msg, { ...safeParams, stackTrace }, options);
  }

  public trace(msg: string, params?: BaseLogParams, options: LogOptions = {}) {
    const safeParams = params ?? {};
    this._emit("trace", msg, safeParams, options);
  }

  public debug(msg: string, params?: BaseLogParams, options: LogOptions = {}) {
    const safeParams = params ?? {};
    this._emit("debug", msg, safeParams, options);
  }

  public fatal(msg: string, params?: BaseLogParams, options: LogOptions = {}) {
    const safeParams = params ?? {};
    this._emit("fatal", msg, safeParams, options);
  }

  public verbose(msg: string, params?: BaseLogParams, options: LogOptions = {}) {
    const safeParams = params ?? {};
    this._emit("trace", msg, safeParams, options);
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

  public getFileLine(options: LogOptions = {}): { filename?: string; line?: number } {
    if (!isDev) return {};
    try {
      const splitCount = (options.functionDepth ?? 0) + 4; // +4: Error / getFileLine / _emit / publicMethod
      const stack = new Error().stack;
      const frame = stack ? stack.split(/\n +at /)[splitCount].trim() : "";
      const match = frame.match(/\(([^)]+)\)/);
      const component = match ? match[1] : "";
      return {
        filename: component.replace(process.cwd(), "").substring(1).split(":")[0],
        line: Number(component.split(":")[1]),
      };
    } catch {
      return {};
    }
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

  public setLoggerMasking(params: string[] = []) {
    this.maskingSessionService.setMasking(params);
  }
}

export const commonLogger = new CommonLoggerService(new RequestInformationService(), new MaskingSessionService());
