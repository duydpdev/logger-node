import path from "node:path";

import dayjs from "dayjs";

import { LogOptions } from "./common-logger.service.i";
import { RequestInformationService } from "./request-information";
import { MaskingSessionService } from "./masking-session/masking-session.service";
import { HelperFunctions } from "./utils/helper-functions";

// ------------------------------------------------------------------------------------------------

export const dateFormat = "YYYY-MM-DD HH:mm:ss.SSSZ";

export const logLevel = process.env.LOG_LEVEL;

export interface ICommonWriter {
  log: (msg: string) => void;
}

export class CommonLoggerService {
  public writer: ICommonWriter;
  public logTrace: boolean;
  public logInfo: boolean;
  public logWarn: boolean;
  public logError: boolean;
  public logDebug: boolean;
  public logFatal: boolean;

  constructor(
    public requestInformationService: RequestInformationService,
    public maskingSessionService: MaskingSessionService,
  ) {
    this.writer = console;
    this.logTrace = HelperFunctions.getLogLevel(process.env.LOG_LEVEL, "trace");
    this.logInfo = HelperFunctions.getLogLevel(process.env.LOG_LEVEL, "info");
    this.logWarn = HelperFunctions.getLogLevel(process.env.LOG_LEVEL, "warn");
    this.logError = HelperFunctions.getLogLevel(process.env.LOG_LEVEL, "error");
    this.logDebug = HelperFunctions.getLogLevel(process.env.LOG_LEVEL, "debug");
    this.logFatal = HelperFunctions.getLogLevel(process.env.LOG_LEVEL, "fatal");
  }

  public _log(level: string, message: string, params: any = ""): void {
    const module = params?.params?.module ? `[${params.params.module}]` : "[-]";
    const rid = params?.params?.rid ? `[${params.params.rid}]` : "[-]";
    const sid = params?.params?.sid ? `[${params.params.sid}]` : "";
    this.writer.log(
      `${dayjs().format(dateFormat)}    [${level}] ${module}${rid}${sid} ${message}    ${params ? JSON.stringify(params) : ""}`,
    );
  }

  public verbose(msg: string, params: any = {}, options: LogOptions = {}): void {
    const logParams = {
      messageLevel: "Trace",
      ...this.getFileLine(options.functionDepth),
      params: this.maskingSessionService.getMasking(params),
      userId: params.rid ? this.requestInformationService.get(params.rid).userId : undefined,
    };
    this.logTrace && this._log("trace", msg, logParams);
  }

  public trace(msg: string, params: any = {}, options: LogOptions = {}): void {
    const logParams = {
      messageLevel: "Trace",
      ...this.getFileLine(options.functionDepth),
      params: this.maskingSessionService.getMasking(params),
      userId: params.rid ? this.requestInformationService.get(params.rid).userId : undefined,
    };
    this.logTrace && this._log("trace", msg, logParams);
  }

  public debug(msg: string, params: any = {}, options: LogOptions = {}): void {
    const logParams = {
      messageLevel: "Debug",
      ...this.getFileLine(options.functionDepth),
      params: this.maskingSessionService.getMasking(params),
      userId: params.rid ? this.requestInformationService.get(params.rid).userId : undefined,
    };
    this.logDebug && this._log("debug", msg, logParams);
  }

  public info(msg: string, params: any = {}, options: LogOptions = {}): void {
    const logParams = {
      messageLevel: "Info",
      ...this.getFileLine(options.functionDepth),
      params: this.maskingSessionService.getMasking(params),
      userId: params.rid ? this.requestInformationService.get(params.rid).userId : undefined,
    };
    this.logInfo && this._log("info", msg, logParams);
  }

  public warn(msg: string, params: any = {}, options: LogOptions = {}): void {
    const logParams = {
      messageLevel: "Warn",
      ...this.getFileLine(options.functionDepth),
      params: this.maskingSessionService.getMasking(params),
      userId: params.rid ? this.requestInformationService.get(params.rid).userId : undefined,
    };
    this.logWarn && this._log("warn", msg, logParams);
  }

  public error(msg: string, stackTrace?: string, params: any = {}, options: LogOptions = {}): void {
    const logParamsError = {
      messageLevel: "Error",
      ...this.getFileLine(options.functionDepth),
      params: this.maskingSessionService.getMasking(params),
      userId: params.rid ? this.requestInformationService.get(params.rid).userId : undefined,
    };
    const logParamsTrace = {
      messageLevel: "Trace",
      ...this.getFileLine(options.functionDepth),
      stackTrace,
      params: this.maskingSessionService.getMasking(params),
      userId: params.rid ? this.requestInformationService.get(params.rid).userId : undefined,
    };
    this.logError && this._log("error", msg, logParamsError);
    this.logTrace && this._log("trace", msg, logParamsTrace);
  }

  public fatal(msg: string, params: any = {}, options: LogOptions = {}): void {
    const logParams = {
      messageLevel: "Fatal",
      ...this.getFileLine(options.functionDepth),
      params: this.maskingSessionService.getMasking(params),
      userId: params.rid ? this.requestInformationService.get(params.rid).userId : undefined,
    };
    this.logFatal && this._log("fatal", msg, logParams);
  }

  public get log() {
    return this.info;
  }

  public getFileLine(functionDepth = 0): { filename: string; line?: number } {
    try {
      const stack = new Error().stack;
      const splitCount = functionDepth > 0 ? functionDepth + 3 : 3;
      const component = stack
        ? stack
            .split(/\n +at /)
            [splitCount].trim()
            .split(/\s/)[1]
            .replaceAll(/\(|\)/g, "")
        : "";

      return {
        filename: component.replace(process.cwd(), "").substring(1).split(":")[0],
        line: Number(path.basename(component).split(":")[1]),
      };
    } catch {
      return {
        filename: "<fail to get>",
      };
    }
  }

  public cutOffString(input: string, maxLength = 1000000): string {
    try {
      if (!input || input.length < maxLength) {
        return input;
      }
      return input.substring(0, maxLength) + " ...";
    } catch {
      return input;
    }
  }

  public checkLevelLog(level: string): boolean {
    console.log("logLevel", logLevel);
    return HelperFunctions.getLogLevel(process.env.LOG_LEVEL, level);
  }

  public setLoggerMasking(params: any[] = []): void {
    this.maskingSessionService.setMasking(params);
  }
}

export const commonLogger = new CommonLoggerService(new RequestInformationService(), new MaskingSessionService());
