import type { Rid } from "./utils/service.i";

export interface LogOptions {
  functionDepth?: number;
}

export interface PrettyPrintOptions {
  /** Apply ANSI color codes to output. Default: true */
  colorize?: boolean;
  /** Translate epoch time to human-readable format. E.g. "yyyy-mm-dd HH:MM:ss.l". Default: "yyyy-mm-dd HH:MM:ss.l" */
  translateTime?: string;
  /** Comma-separated list of log fields to hide. E.g. "pid,hostname,module" */
  ignore?: string;
  /** Comma-separated list of log fields to show (overrides ignore). */
  include?: string;
  /** Print each log entry on a single line. Default: false */
  singleLine?: boolean;
  /** Print level label before timestamp instead of after. Default: false */
  levelFirst?: boolean;
  /** Hide the logged object — only show the message. Default: false */
  hideObject?: boolean;
  /** Comma-separated list of error object keys to display. E.g. "message,stack" */
  errorProps?: string;
  /** Minimum log level to print (filters below this level). E.g. "warn" */
  minimumLevel?: "trace" | "debug" | "info" | "warn" | "error" | "fatal";
}

export interface LoggerConfigOptions {
  prettyPrint?: PrettyPrintOptions;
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
