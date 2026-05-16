import { describe, it, expect, vi, beforeEach } from "vitest";

import { CommonLoggerService } from "../common-logger.service";

import { HttpClientLoggerService } from "./http-client-logger.service";

vi.mock("pino", () => {
  const makeMockLogger = () => {
    const log: any = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      trace: vi.fn(),
      debug: vi.fn(),
      fatal: vi.fn(),
      isLevelEnabled: vi.fn().mockReturnValue(true),
      child: vi.fn(),
    };
    log.child.mockImplementation(() => makeMockLogger());
    return log;
  };
  const pino = vi.fn(() => makeMockLogger());
  (pino as any).stdTimeFunctions = { isoTime: vi.fn() };
  return { default: pino };
});

describe("HttpClientLoggerService", () => {
  let common: CommonLoggerService;
  let service: HttpClientLoggerService;
  let childLogger: any;

  beforeEach(() => {
    common = new CommonLoggerService();
    service = new HttpClientLoggerService(common);
    childLogger = (service as any).pino;
  });

  describe("request", () => {
    it("calls child.info with message 'Send {METHOD} {url-no-query}'", () => {
      service.request({ reqParams: { rid: 1 }, sid: 1, method: "GET", url: "/api/users" });
      expect(childLogger.info).toHaveBeenCalledTimes(1);
      const [params, message] = childLogger.info.mock.calls[0];
      expect(message).toBe("Send GET /api/users");
      expect(params.method).toBe("GET");
      expect(params.url).toBe("/api/users");
    });

    it("strips query from msg but retains full URL in params", () => {
      service.request({
        reqParams: { rid: 1 },
        sid: 1,
        method: "GET",
        url: "https://api/?access_token=secret&id=1",
      });
      const [params, message] = childLogger.info.mock.calls[0];
      expect(message).not.toContain("access_token");
      expect(message).not.toContain("?");
      expect(params.url).toContain("access_token");
    });

    it("passes body as raw object (not pre-stringified)", () => {
      const data = { name: "John", password: "secret" };
      service.request({ reqParams: { rid: 1 }, sid: 1, method: "POST", url: "/api", data });
      const [params] = childLogger.info.mock.calls[0];
      expect(params.body).toEqual(data);
      expect(typeof params.body).toBe("object");
    });
  });

  describe("success", () => {
    it("computes processingTime", () => {
      const response = { status: 200, data: { ok: true }, headers: {} } as any;
      service.success({ reqParams: { rid: 1 }, sid: 1, startTime: 1000, endTime: 1045, method: "GET", url: "/api/users", response });
      const [params, message] = childLogger.info.mock.calls[0];
      expect(params.processingTime).toBe("45ms");
      expect(message).toContain("45ms");
    });

    it("passes response body raw", () => {
      const response = { status: 200, data: { key: "value" }, headers: {} } as any;
      service.success({ reqParams: { rid: 1 }, sid: 1, startTime: 1000, endTime: 1045, method: "GET", url: "/api/users", response });
      const [params] = childLogger.info.mock.calls[0];
      expect(params.body).toEqual({ key: "value" });
    });
  });

  describe("fail", () => {
    it("status>=500 logs warn", () => {
      service.fail({
        reqParams: { rid: 1 },
        sid: 1,
        startTime: 1000,
        endTime: 1100,
        method: "GET",
        url: "/api",
        err: { status: 500, message: "Internal" },
      });
      expect(childLogger.warn).toHaveBeenCalledTimes(1);
      const [, message] = childLogger.warn.mock.calls[0];
      expect(message).toContain("Error: Internal");
    });

    it("status<200 logs warn", () => {
      service.fail({
        reqParams: { rid: 1 },
        sid: 1,
        startTime: 1000,
        endTime: 1050,
        method: "GET",
        url: "/api",
        err: { status: 100, message: "Continue" },
      });
      expect(childLogger.warn).toHaveBeenCalledTimes(1);
    });

    it("status 4xx logs warn (RT3.2 fix)", () => {
      service.fail({
        reqParams: { rid: 1 },
        sid: 1,
        startTime: 1000,
        endTime: 1050,
        method: "GET",
        url: "/api",
        err: { status: 400, message: "Bad" },
      });
      expect(childLogger.warn).toHaveBeenCalledTimes(1);
      expect(childLogger.info).not.toHaveBeenCalled();
    });

    it("status 2xx logs info", () => {
      service.fail({ reqParams: { rid: 1 }, sid: 1, startTime: 1000, endTime: 1050, method: "GET", url: "/api", err: { status: 200 } });
      expect(childLogger.info).toHaveBeenCalledTimes(1);
      expect(childLogger.warn).not.toHaveBeenCalled();
    });

    it("err without status defaults to 500", () => {
      service.fail({
        reqParams: { rid: 1 },
        sid: 1,
        startTime: 1000,
        endTime: 1050,
        method: "GET",
        url: "/api",
        err: { message: "Unknown" },
      });
      expect(childLogger.warn).toHaveBeenCalledTimes(1);
    });
  });
});
