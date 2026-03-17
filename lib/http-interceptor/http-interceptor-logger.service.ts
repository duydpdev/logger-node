import { CommonLoggerService } from "../common-logger.service";
import { Rid } from "..";

// ----------------------------------------------

export class HttpInterceptorLoggerService {
  public constructor(public logger: CommonLoggerService) {}

  public request(rid: Rid, method: string, url: string, body: object, headers: object, queryParams: object) {
    const message = `Request ${method} ${url}`;
    const params = {
      module: "http-interceptor",
      rid,
      type: "Request",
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
    const processingTime = `${endTime - startTime}ms`;
    const message = `Response ${method} ${url} status:${status} ${processingTime}`;
    const params = {
      module: "http-interceptor",
      rid,
      type: "Response",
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
    const processingTime = `${endTime - startTime}ms`;
    const message = `Response ${method} ${url} status:${status} ${processingTime}. Error: ${err?.message}`;
    const params = {
      module: "http-interceptor",
      rid,
      type: "Response",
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
