import { describe, it, expect, vi, beforeEach } from "vitest";

import { CommonLoggerService } from "../common-logger.service";
import { RequestInformationService } from "../request-information";
import { MaskingSessionService } from "../masking-session/masking-session.service";

import { HttpClientLoggerService } from "./http-client-logger.service";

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

describe("HttpClientLoggerService", () => {
  let service: HttpClientLoggerService;
  let mockCommonLogger: CommonLoggerService;

  beforeEach(() => {
    mockCommonLogger = new CommonLoggerService(new RequestInformationService(), new MaskingSessionService());
    mockCommonLogger.info = vi.fn();
    mockCommonLogger.warn = vi.fn();
    mockCommonLogger.cutOffString = vi.fn((input: string) => input);
    service = new HttpClientLoggerService(mockCommonLogger);
  });

  describe("request", () => {
    it("should call logger.info with correct module and message", () => {
      service.request({ reqParams: { rid: 1 }, sid: 1, method: "GET", url: "/api/users" });
      expect(mockCommonLogger.info).toHaveBeenCalledTimes(1);
      const [message, params, options] = (mockCommonLogger.info as any).mock.calls[0];
      expect(message).toBe("Send GET /api/users");
      expect(params.module).toBe("http-client");
      expect(params.method).toBe("GET");
      expect(params.url).toBe("/api/users");
      expect(options).toEqual({ functionDepth: 1 });
    });

    it("should stringify and cutOff body when data provided", () => {
      const data = { name: "John" };
      service.request({ reqParams: { rid: 1 }, sid: 1, method: "POST", url: "/api/users", data });
      expect(mockCommonLogger.cutOffString).toHaveBeenCalledWith(JSON.stringify(data));
    });
  });

  describe("success", () => {
    it("should compute processingTime correctly", () => {
      const response = { status: 200, data: { ok: true }, headers: {} } as any;
      service.success({ reqParams: { rid: 1 }, sid: 1, startTime: 1000, endTime: 1045, method: "GET", url: "/api/users", response });
      expect(mockCommonLogger.info).toHaveBeenCalledTimes(1);
      const [message, params] = (mockCommonLogger.info as any).mock.calls[0];
      expect(params.processingTime).toBe("45ms");
      expect(message).toContain("45ms");
      expect(params.module).toBe("http-client");
    });

    it("should stringify and cutOff response body", () => {
      const response = { status: 200, data: { key: "value" }, headers: {} } as any;
      service.success({ reqParams: { rid: 1 }, sid: 1, startTime: 1000, endTime: 1045, method: "GET", url: "/api/users", response });
      expect(mockCommonLogger.cutOffString).toHaveBeenCalledWith(JSON.stringify(response.data));
    });
  });

  describe("fail", () => {
    it("should use logger.warn for status >= 500", () => {
      const err = { status: 500, message: "Internal error" };
      service.fail({ reqParams: { rid: 1 }, sid: 1, startTime: 1000, endTime: 1100, method: "GET", url: "/api/users", err });
      expect(mockCommonLogger.warn).toHaveBeenCalledTimes(1);
      const [message, params] = (mockCommonLogger.warn as any).mock.calls[0];
      expect(params.processingTime).toBe("100ms");
      expect(message).toContain("Error: Internal error");
    });

    it("should use logger.warn for status < 200", () => {
      const err = { status: 100, message: "Continue" };
      service.fail({ reqParams: { rid: 1 }, sid: 1, startTime: 1000, endTime: 1050, method: "GET", url: "/api", err });
      expect(mockCommonLogger.warn).toHaveBeenCalledTimes(1);
    });

    it("should use logger.info for 2xx-4xx status", () => {
      const err = { status: 400, message: "Bad request" };
      service.fail({ reqParams: { rid: 1 }, sid: 1, startTime: 1000, endTime: 1050, method: "GET", url: "/api", err });
      expect(mockCommonLogger.info).toHaveBeenCalledTimes(1);
      expect(mockCommonLogger.warn).not.toHaveBeenCalled();
    });

    it("should default to status 500 when err has no status", () => {
      const err = { message: "Unknown" };
      service.fail({ reqParams: { rid: 1 }, sid: 1, startTime: 1000, endTime: 1050, method: "GET", url: "/api", err });
      expect(mockCommonLogger.warn).toHaveBeenCalledTimes(1);
    });
  });
});
