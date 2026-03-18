import { AxiosResponse, AxiosRequestConfig } from "axios";

import { CommonLoggerService } from "../common-logger.service";
import { RequestParams } from "../utils/service.i";
import { calcProcessingTime } from "../utils/helper-functions";

// ----------------------------------------------

export interface HttpClientRequestLogInput {
  reqParams: RequestParams;
  sid: number;
  method: string;
  url: string;
  data?: unknown;
  config?: AxiosRequestConfig;
}

export interface HttpClientSuccessLogInput {
  reqParams: RequestParams;
  sid: number;
  startTime: number;
  endTime: number;
  method: string;
  url: string;
  response: AxiosResponse;
}

export interface HttpClientFailLogInput {
  reqParams: RequestParams;
  sid: number;
  startTime: number;
  endTime: number;
  method: string;
  url: string;
  err?: unknown;
  data?: unknown;
}

export class HttpClientLoggerService {
  private readonly module = "http-client";

  public constructor(public logger: CommonLoggerService) {}

  private normalizeStatus(value: unknown): number | undefined {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() !== "") {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
    return undefined;
  }

  private getStatusCode(err: unknown): number {
    if (!err || typeof err !== "object") return 500;

    if ("status" in err) {
      const status = this.normalizeStatus(err.status);
      if (status !== undefined) return status;
    }

    if ("code" in err) {
      const status = this.normalizeStatus(err.code);
      if (status !== undefined) return status;
    }

    if ("getStatus" in err && typeof err.getStatus === "function") {
      const status = this.normalizeStatus(err.getStatus());
      if (status !== undefined) return status;
    }

    return 500;
  }

  private getErrorMessage(err: unknown): string {
    if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
      return err.message;
    }
    return "Unknown error";
  }

  public request({ reqParams, sid, method, url, data, config }: HttpClientRequestLogInput) {
    const params = {
      ...reqParams,
      sid,
      module: this.module,
      method,
      url,
      body: data ? this.logger.cutOffString(this.logger.stringifyForLog(data)) : undefined,
      config,
    };
    const message = `Send ${method} ${url}`;
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public success({ reqParams, sid, startTime, endTime, method, url, response }: HttpClientSuccessLogInput) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const params = {
      ...reqParams,
      sid,
      module: this.module,
      method,
      url,
      status: response.status,
      body: this.logger.cutOffString(this.logger.stringifyForLog(response.data)),
      headers: response.headers,
      processingTime,
    };
    const message = `Receive ${method} ${url} status:${response.status} ${processingTime}`;
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public fail({ reqParams, sid, startTime, endTime, method, url, err = {}, data }: HttpClientFailLogInput) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const status = this.getStatusCode(err);
    const params = {
      ...reqParams,
      sid,
      module: this.module,
      method,
      url,
      status,
      body: data ? this.logger.cutOffString(this.logger.stringifyForLog(data)) : undefined,
      processingTime,
      err,
    };

    if (status < 200 || 500 <= status) {
      const message = `Receive: ${method} ${url} status:${status} ${processingTime}. Error: ${this.getErrorMessage(err)}`;
      this.logger.warn(message, params, { functionDepth: 1 });
      return;
    }

    const message = `Receive: ${method} ${url} status:${status} ${processingTime}`;
    this.logger.info(message, params, { functionDepth: 1 });
  }
}
