export interface LogOptions {
  functionDepth?: number;
}

export interface ILogLevel {
  fatal: number;
  error: number;
  warn: number;
  info: number;
  debug: number;
  trace: number;
}
