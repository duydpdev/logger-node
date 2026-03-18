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
