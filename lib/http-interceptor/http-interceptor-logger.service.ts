import { CommonLoggerService } from "../common-logger.service";
import { calcProcessingTime } from "../utils/helper-functions";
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

  public constructor(public logger: CommonLoggerService) {}

  private getErrorMessage(err: unknown): string {
    if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
      return err.message;
    }
    return "Unknown error";
  }

  public request({ rid, method, url, body, headers, queryParams }: HttpInterceptorRequestLogInput) {
    const message = `Request ${method} ${url}`;
    const params = {
      module: this.module,
      rid,
      type: "Request" as const,
      method,
      url,
      body: this.logger.cutOffString(this.logger.stringifyForLog(body)),
      headers,
      queryParams,
    };
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public response({ rid, startTime, endTime, method, url, status, body, headers }: HttpInterceptorResponseLogInput) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const message = `Response ${method} ${url} status:${status} ${processingTime}`;
    const params = {
      module: this.module,
      rid,
      type: "Response" as const,
      method,
      url,
      status,
      body: this.logger.cutOffString(this.logger.stringifyForLog(body)),
      headers,
      processingTime,
    };
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public fail({ rid, startTime, endTime, method, url, status, headers, err = {} }: HttpInterceptorFailLogInput) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const message = `Response ${method} ${url} status:${status} ${processingTime}. Error: ${this.getErrorMessage(err)}`;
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
