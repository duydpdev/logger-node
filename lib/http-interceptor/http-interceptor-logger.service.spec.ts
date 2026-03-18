import { describe, it, expect, vi, beforeEach } from "vitest";

import { CommonLoggerService } from "../common-logger.service";
import { RequestInformationService } from "../request-information";
import { MaskingSessionService } from "../masking-session/masking-session.service";

import { HttpInterceptorLoggerService } from "./http-interceptor-logger.service";

vi.mock("pino", () => {
  const mockLogger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    trace: vi.fn(),
    debug: vi.fn(),
    fatal: vi.fn(),
    isLevelEnabled: vi.fn().mockReturnValue(true),
  };
  const pino = vi.fn(() => mockLogger);
  (pino as any).__mockLogger = mockLogger;
  (pino as any).stdTimeFunctions = { isoTime: vi.fn() };
  return { default: pino };
});

describe("HttpInterceptorLoggerService", () => {
  let service: HttpInterceptorLoggerService;
  let mockCommonLogger: CommonLoggerService;

  beforeEach(() => {
    mockCommonLogger = new CommonLoggerService(new RequestInformationService(), new MaskingSessionService());
    mockCommonLogger.info = vi.fn();
    mockCommonLogger.warn = vi.fn();
    mockCommonLogger.cutOffString = vi.fn((input: string) => input);
    service = new HttpInterceptorLoggerService(mockCommonLogger);
  });

  describe("request", () => {
    it("should call logger.info with correct module and message", () => {
      service.request({ rid: 1, method: "GET", url: "/api/users", body: {}, headers: {}, queryParams: {} });
      expect(mockCommonLogger.info).toHaveBeenCalledTimes(1);
      const [message, params, options] = (mockCommonLogger.info as any).mock.calls[0];
      expect(message).toBe("Request GET /api/users");
      expect(params.module).toBe("http-interceptor");
      expect(params.rid).toBe(1);
      expect(params.type).toBe("Request");
      expect(options).toEqual({ functionDepth: 1 });
    });

    it("should stringify and cutOff body", () => {
      const body = { data: "test" };
      service.request({ rid: 1, method: "POST", url: "/api", body, headers: {}, queryParams: {} });
      expect(mockCommonLogger.cutOffString).toHaveBeenCalledWith(JSON.stringify(body));
    });
  });

  describe("response", () => {
    it("should compute processingTime correctly", () => {
      service.response({ rid: 1, startTime: 1000, endTime: 1200, method: "GET", url: "/api/users", status: 200, body: {}, headers: {} });
      expect(mockCommonLogger.info).toHaveBeenCalledTimes(1);
      const [message, params] = (mockCommonLogger.info as any).mock.calls[0];
      expect(params.processingTime).toBe("200ms");
      expect(params.module).toBe("http-interceptor");
      expect(params.type).toBe("Response");
      expect(message).toContain("200ms");
    });

    it("should stringify and cutOff response body", () => {
      const body = { result: "ok" };
      service.response({ rid: 1, startTime: 1000, endTime: 1200, method: "GET", url: "/api/users", status: 200, body, headers: {} });
      expect(mockCommonLogger.cutOffString).toHaveBeenCalledWith(JSON.stringify(body));
    });
  });

  describe("fail", () => {
    it("should always use logger.warn", () => {
      const err = { message: "timeout" };
      service.fail({ rid: 1, startTime: 1000, endTime: 1300, method: "GET", url: "/api", status: 500, headers: {}, err });
      expect(mockCommonLogger.warn).toHaveBeenCalledTimes(1);
      expect(mockCommonLogger.info).not.toHaveBeenCalled();
      const [message, params] = (mockCommonLogger.warn as any).mock.calls[0];
      expect(params.processingTime).toBe("300ms");
      expect(message).toContain("Error: timeout");
    });
  });
});
