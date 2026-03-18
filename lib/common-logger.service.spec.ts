import { describe, it, expect, vi, beforeEach } from "vitest";
import { CommonLoggerService } from "./common-logger.service";
import { RequestInformationService } from "./request-information";
import { MaskingSessionService } from "./masking-session/masking-session.service";

// Mock pino — must be before any import that uses it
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

describe("CommonLoggerService", () => {
  let service: CommonLoggerService;
  let mockPinoLogger: any;

  beforeEach(async () => {
    vi.clearAllMocks();
    const pino = await import("pino");
    mockPinoLogger = (pino.default as any).__mockLogger;
    const reqInfoService = new RequestInformationService();
    reqInfoService.initialize();
    const maskingService = new MaskingSessionService();
    service = new CommonLoggerService(reqInfoService, maskingService);
    // Inject mock after construction to avoid pino-pretty transport spawn
    service.pinoLogger = mockPinoLogger;
  });

  describe("log level methods", () => {
    it("info() should call pinoLogger.info with correct logParams", () => {
      const params = { module: "test", rid: 1 };
      service.info("test message", params);
      expect(mockPinoLogger.info).toHaveBeenCalledTimes(1);
      const [logParams, msg] = mockPinoLogger.info.mock.calls[0];
      expect(msg).toBe("test message");
      expect(logParams.messageLevel).toBe("Info");
      expect(logParams.params).toEqual(params);
    });

    it("warn() should call pinoLogger.warn", () => {
      service.warn("warning");
      expect(mockPinoLogger.warn).toHaveBeenCalledTimes(1);
      const [logParams] = mockPinoLogger.warn.mock.calls[0];
      expect(logParams.messageLevel).toBe("Warn");
    });

    it("error() should call pinoLogger.error AND pinoLogger.trace", () => {
      service.error("error msg", "stack trace here", { module: "test" });
      expect(mockPinoLogger.error).toHaveBeenCalledTimes(1);
      expect(mockPinoLogger.trace).toHaveBeenCalledTimes(1);
      const [traceParams] = mockPinoLogger.trace.mock.calls[0];
      expect(traceParams.params.stackTrace).toBe("stack trace here");
    });

    it("trace() should call pinoLogger.trace", () => {
      service.trace("trace msg");
      expect(mockPinoLogger.trace).toHaveBeenCalledTimes(1);
      const [logParams] = mockPinoLogger.trace.mock.calls[0];
      expect(logParams.messageLevel).toBe("Trace");
    });

    it("debug() should call pinoLogger.debug", () => {
      service.debug("debug msg");
      expect(mockPinoLogger.debug).toHaveBeenCalledTimes(1);
      const [logParams] = mockPinoLogger.debug.mock.calls[0];
      expect(logParams.messageLevel).toBe("Debug");
    });

    it("fatal() should call pinoLogger.fatal", () => {
      service.fatal("fatal msg");
      expect(mockPinoLogger.fatal).toHaveBeenCalledTimes(1);
      const [logParams] = mockPinoLogger.fatal.mock.calls[0];
      expect(logParams.messageLevel).toBe("Fatal");
    });

    it("verbose() should behave identically to trace()", () => {
      service.verbose("verbose msg");
      expect(mockPinoLogger.trace).toHaveBeenCalledTimes(1);
      const [logParams] = mockPinoLogger.trace.mock.calls[0];
      expect(logParams.messageLevel).toBe("Trace");
    });
  });

  describe("cutOffString", () => {
    it("should return input unchanged when under maxLength", () => {
      expect(service.cutOffString("short")).toBe("short");
    });

    it("should truncate when exceeding maxLength", () => {
      const result = service.cutOffString("abcdefghij", 5);
      expect(result).toBe("abcde ...");
    });

    it("should handle empty input", () => {
      expect(service.cutOffString("")).toBe("");
    });

    it("should handle null/undefined input gracefully", () => {
      expect(service.cutOffString(null as any)).toBe(null);
    });
  });

  describe("checkLevelLog", () => {
    it("should delegate to pinoLogger.isLevelEnabled", () => {
      service.checkLevelLog("info");
      expect(mockPinoLogger.isLevelEnabled).toHaveBeenCalledWith("info");
    });
  });

  describe("setLoggerMasking", () => {
    it("should delegate to maskingSessionService.setMasking", () => {
      const spy = vi.spyOn(service.maskingSessionService, "setMasking");
      service.setLoggerMasking(["password", "token"]);
      expect(spy).toHaveBeenCalledWith(["password", "token"]);
    });
  });

  describe("userId resolution", () => {
    it("should resolve userId from requestInformationService when rid is provided", () => {
      service.requestInformationService.set({ rid: 1, userId: "user123" });
      service.info("test", { module: "test", rid: 1 });
      const [logParams] = mockPinoLogger.info.mock.calls[0];
      expect(logParams.userId).toBe("user123");
    });

    it("should set userId to undefined when no rid", () => {
      service.info("test", { module: "test" });
      const [logParams] = mockPinoLogger.info.mock.calls[0];
      expect(logParams.userId).toBeUndefined();
    });
  });

  describe("masking", () => {
    it("should mask params via maskingSessionService", () => {
      service.setLoggerMasking(["password"]);
      service.info("test", { module: "test", password: "secret123" });
      const [logParams] = mockPinoLogger.info.mock.calls[0];
      expect(logParams.params.password).toBe("*****");
    });
  });
});
