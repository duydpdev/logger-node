import { AxiosResponse, AxiosRequestConfig } from "axios";
import type { Logger as PinoLogger } from "pino";

import { CommonLoggerService } from "../common-logger.service";
import { RequestParams } from "../utils/service.i";
import { calcProcessingTime, getErrorMessage, stripUrlQuery } from "../utils/helper-functions";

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
  private readonly pino: PinoLogger;

  public constructor(public logger: CommonLoggerService) {
    this.pino = logger.child({ module: this.module });
  }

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

  public request({ reqParams, sid, method, url, data, config }: HttpClientRequestLogInput) {
    const params = {
      ...reqParams,
      sid,
      method,
      url,
      body: data,
      config,
    };
    this.pino.info(params, `Send ${method} ${stripUrlQuery(url)}`);
  }

  public success({ reqParams, sid, startTime, endTime, method, url, response }: HttpClientSuccessLogInput) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const params = {
      ...reqParams,
      sid,
      method,
      url,
      status: response.status,
      body: response.data,
      headers: response.headers,
      processingTime,
    };
    this.pino.info(params, `Receive ${method} ${stripUrlQuery(url)} status:${response.status} ${processingTime}`);
  }

  public fail({ reqParams, sid, startTime, endTime, method, url, err = {}, data }: HttpClientFailLogInput) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const status = this.getStatusCode(err);
    const params = {
      ...reqParams,
      sid,
      method,
      url,
      status,
      body: data,
      processingTime,
      err,
    };

    const safeUrl = stripUrlQuery(url);
    if (status < 200 || status >= 400) {
      this.pino.warn(params, `Receive: ${method} ${safeUrl} status:${status} ${processingTime}. Error: ${getErrorMessage(err)}`);
      return;
    }

    this.pino.info(params, `Receive: ${method} ${safeUrl} status:${status} ${processingTime}`);
  }
}
