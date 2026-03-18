import { CommonLoggerService } from "../common-logger.service";
import { calcProcessingTime } from "../utils/helper-functions";
import type { Rid } from "../utils/service.i";

// ----------------------------------------------

export class HttpInterceptorLoggerService {
  private readonly module = "http-interceptor";

  public constructor(public logger: CommonLoggerService) {}

  public request(rid: Rid, method: string, url: string, body: object, headers: object, queryParams: object) {
    const message = `Request ${method} ${url}`;
    const params = {
      module: this.module,
      rid,
      type: "Request" as const,
      method,
      url,
      body: this.logger.cutOffString(JSON.stringify(body)),
      headers,
      queryParams,
    };
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public response(
    rid: Rid,
    startTime: number,
    endTime: number,
    method: string,
    url: string,
    status: number,
    body: object,
    headers: object,
  ) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const message = `Response ${method} ${url} status:${status} ${processingTime}`;
    const params = {
      module: this.module,
      rid,
      type: "Response" as const,
      method,
      url,
      status,
      body: this.logger.cutOffString(JSON.stringify(body)),
      headers,
      processingTime,
    };
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public fail(rid: Rid, startTime: number, endTime: number, method: string, url: string, status: number, headers: object, err: any = {}) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const message = `Response ${method} ${url} status:${status} ${processingTime}. Error: ${err?.message}`;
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
