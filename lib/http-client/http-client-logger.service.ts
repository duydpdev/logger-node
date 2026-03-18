import { AxiosResponse, AxiosRequestConfig } from "axios";

import { CommonLoggerService } from "../common-logger.service";
import { RequestParams } from "../utils/service.i";
import { calcProcessingTime } from "../utils/helper-functions";

// ----------------------------------------------

export class HttpClientLoggerService {
  private readonly module = "http-client";

  public constructor(public logger: CommonLoggerService) {}

  public request(reqParams: RequestParams, sid: number, method: string, url: string, data?: any, config?: AxiosRequestConfig) {
    const params = {
      ...reqParams,
      sid,
      module: this.module,
      method,
      url,
      body: data ? this.logger.cutOffString(JSON.stringify(data)) : undefined,
      config,
    };
    const message = `Send ${method} ${url}`;
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public success(
    reqParams: RequestParams,
    sid: number,
    startTime: number,
    endTime: number,
    method: string,
    url: string,
    response: AxiosResponse,
  ) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const params = {
      ...reqParams,
      sid,
      module: this.module,
      method,
      url,
      status: response.status,
      body: this.logger.cutOffString(JSON.stringify(response.data)),
      headers: response.headers,
      processingTime,
    };
    const message = `Receive ${method} ${url} status:${response.status} ${processingTime}`;
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public fail(
    reqParams: RequestParams,
    sid: number,
    startTime: number,
    endTime: number,
    method: string,
    url: string,
    err: any = {},
    data?: any,
  ) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const status = err && err.status ? err.status : err.code ? err.code : err.getStatus ? err.getStatus() : 500;
    const params = {
      ...reqParams,
      sid,
      module: this.module,
      method,
      url,
      status,
      body: data ? this.logger.cutOffString(JSON.stringify(data)) : undefined,
      processingTime,
      err,
    };

    if (status < 200 || 500 <= status) {
      const message = `Receive: ${method} ${url} status:${status} ${processingTime}. Error: ${err?.message}`;
      this.logger.warn(message, params, { functionDepth: 1 });
      return;
    }

    const message = `Receive: ${method} ${url} status:${status} ${processingTime}`;
    this.logger.info(message, params, { functionDepth: 1 });
  }
}
