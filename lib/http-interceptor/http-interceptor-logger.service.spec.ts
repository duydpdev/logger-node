import { describe, it, expect, vi, beforeEach } from "vitest";

import { CommonLoggerService } from "../common-logger.service";

import { HttpInterceptorLoggerService } from "./http-interceptor-logger.service";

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

describe("HttpInterceptorLoggerService", () => {
  let common: CommonLoggerService;
  let service: HttpInterceptorLoggerService;
  let childLogger: any;

  beforeEach(() => {
    common = new CommonLoggerService();
    service = new HttpInterceptorLoggerService(common);
    childLogger = (service as any).pino;
  });

  describe("request", () => {
    it("calls child.info with type Request", () => {
      service.request({ rid: 1, method: "GET", url: "/api/users", body: {}, headers: {}, queryParams: {} });
      expect(childLogger.info).toHaveBeenCalledTimes(1);
      const [params, message] = childLogger.info.mock.calls[0];
      expect(message).toBe("Request GET /api/users");
      expect(params.rid).toBe(1);
      expect(params.type).toBe("Request");
    });

    it("passes body raw (not stringified)", () => {
      const body = { data: "test", password: "x" };
      service.request({ rid: 1, method: "POST", url: "/api", body, headers: {}, queryParams: {} });
      const [params] = childLogger.info.mock.calls[0];
      expect(params.body).toEqual(body);
    });

    it("strips query string from msg", () => {
      service.request({ rid: 1, method: "GET", url: "/api?token=abc", body: {}, headers: {}, queryParams: {} });
      const [, message] = childLogger.info.mock.calls[0];
      expect(message).not.toContain("token=abc");
    });
  });

  describe("response", () => {
    it("computes processingTime", () => {
      service.response({ rid: 1, startTime: 1000, endTime: 1200, method: "GET", url: "/api", status: 200, body: {}, headers: {} });
      const [params, message] = childLogger.info.mock.calls[0];
      expect(params.processingTime).toBe("200ms");
      expect(params.type).toBe("Response");
      expect(message).toContain("200ms");
    });
  });

  describe("fail", () => {
    it("always uses child.warn", () => {
      service.fail({
        rid: 1,
        startTime: 1000,
        endTime: 1300,
        method: "GET",
        url: "/api",
        status: 500,
        headers: {},
        err: { message: "timeout" },
      });
      expect(childLogger.warn).toHaveBeenCalledTimes(1);
      const [params, message] = childLogger.warn.mock.calls[0];
      expect(params.processingTime).toBe("300ms");
      expect(message).toContain("Error: timeout");
    });
  });
});
