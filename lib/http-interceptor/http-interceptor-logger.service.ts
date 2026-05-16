import type { Logger as PinoLogger } from "pino";

import { CommonLoggerService } from "../common-logger.service";
import { calcProcessingTime, getErrorMessage, stripUrlQuery } from "../utils/helper-functions";
import type { Rid } from "../utils/service.i";

// ----------------------------------------------

export interface HttpInterceptorRequestLogInput {
  rid: Rid;
  method: string;
  url: string;
  body: unknown;
  headers: object;
  queryParams: object;
}

export interface HttpInterceptorResponseLogInput {
  rid: Rid;
  startTime: number;
  endTime: number;
  method: string;
  url: string;
  status: number;
  body: unknown;
  headers: object;
}

export interface HttpInterceptorFailLogInput {
  rid: Rid;
  startTime: number;
  endTime: number;
  method: string;
  url: string;
  status: number;
  headers: object;
  err?: unknown;
}

export class HttpInterceptorLoggerService {
  private readonly module = "http-interceptor";
  private readonly pino: PinoLogger;

  public constructor(public logger: CommonLoggerService) {
    this.pino = logger.child({ module: this.module });
  }

  public request({ rid, method, url, body, headers, queryParams }: HttpInterceptorRequestLogInput) {
    const params = {
      rid,
      type: "Request" as const,
      method,
      url,
      body,
      headers,
      queryParams,
    };
    this.pino.info(params, `Request ${method} ${stripUrlQuery(url)}`);
  }

  public response({ rid, startTime, endTime, method, url, status, body, headers }: HttpInterceptorResponseLogInput) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const params = {
      rid,
      type: "Response" as const,
      method,
      url,
      status,
      body,
      headers,
      processingTime,
    };
    this.pino.info(params, `Response ${method} ${stripUrlQuery(url)} status:${status} ${processingTime}`);
  }

  public fail({ rid, startTime, endTime, method, url, status, headers, err = {} }: HttpInterceptorFailLogInput) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const params = {
      rid,
      type: "Response" as const,
      method,
      url,
      status,
      headers,
      processingTime,
      err,
    };
    this.pino.warn(params, `Response ${method} ${stripUrlQuery(url)} status:${status} ${processingTime}. Error: ${getErrorMessage(err)}`);
  }
}
