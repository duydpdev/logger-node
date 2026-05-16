import { describe, it, expect, vi, beforeEach } from "vitest";

import { CommonLoggerService, createLogger, getDefaultLogger, _resetDefaultLoggerForTest } from "./common-logger.service";

// Mock pino — captures logger constructor + per-instance methods.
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
  const lastMockLogger = makeMockLogger();
  const pino = vi.fn((opts?: any) => {
    (pino as any).__lastOptions = opts;
    (pino as any).__lastMockLogger = lastMockLogger;
    return lastMockLogger;
  });
  (pino as any).__lastMockLogger = lastMockLogger;
  (pino as any).stdTimeFunctions = { isoTime: vi.fn() };
  return { default: pino };
});

describe("CommonLoggerService", () => {
  let service: CommonLoggerService;
  let mockPinoLogger: any;
  let pinoFactory: any;

  beforeEach(async () => {
    vi.clearAllMocks();
    _resetDefaultLoggerForTest();
    const pinoMod = await import("pino");
    pinoFactory = pinoMod.default as any;
    service = new CommonLoggerService();
    mockPinoLogger = (service as any).pinoLogger;
  });

  describe("log level methods", () => {
    it("info() calls pinoLogger.info with correct logParams", () => {
      const params = { module: "test", rid: 1 };
      service.info("test message", params);
      expect(mockPinoLogger.info).toHaveBeenCalledTimes(1);
      const [logParams, msg] = mockPinoLogger.info.mock.calls[0];
      expect(msg).toBe("test message");
      expect(logParams.messageLevel).toBe("Info");
      expect(logParams.params).toEqual(params);
    });

    it("warn() calls pinoLogger.warn", () => {
      service.warn("warning");
      expect(mockPinoLogger.warn).toHaveBeenCalledTimes(1);
      expect(mockPinoLogger.warn.mock.calls[0][0].messageLevel).toBe("Warn");
    });

    it("trace() calls pinoLogger.trace", () => {
      service.trace("trace msg");
      expect(mockPinoLogger.trace).toHaveBeenCalledTimes(1);
    });

    it("debug() calls pinoLogger.debug", () => {
      service.debug("debug msg");
      expect(mockPinoLogger.debug).toHaveBeenCalledTimes(1);
    });

    it("fatal() calls pinoLogger.fatal", () => {
      service.fatal("fatal msg");
      expect(mockPinoLogger.fatal).toHaveBeenCalledTimes(1);
    });

    it("verbose() behaves identically to trace()", () => {
      service.verbose("verbose msg");
      expect(mockPinoLogger.trace).toHaveBeenCalledTimes(1);
    });

    it("log getter forwards to info", () => {
      const log = service.log;
      log("via log getter");
      expect(mockPinoLogger.info).toHaveBeenCalledTimes(1);
      expect(mockPinoLogger.info.mock.calls[0][1]).toBe("via log getter");
    });
  });

  describe("error() signature", () => {
    it("Error instance: emits error + trace lines with stack", () => {
      const err = new Error("boom");
      service.error("op failed", err);
      expect(mockPinoLogger.error).toHaveBeenCalledTimes(1);
      expect(mockPinoLogger.trace).toHaveBeenCalledTimes(1);
      const traceParams = mockPinoLogger.trace.mock.calls[0][0].params;
      expect(traceParams.stackTrace).toContain("boom");
      expect(traceParams.err.message).toBe("boom");
    });

    it("plain params: treats 2nd arg as params (no trace)", () => {
      service.error("plain", { foo: 1 });
      expect(mockPinoLogger.error).toHaveBeenCalledTimes(1);
      expect(mockPinoLogger.trace).not.toHaveBeenCalled();
      expect(mockPinoLogger.error.mock.calls[0][0].params.foo).toBe(1);
    });

    it("string 2nd arg: emits deprecation warn + still logs error+trace", () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      service.error("legacy", "stack-here", { rid: 1 });
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("deprecated"));
      expect(mockPinoLogger.error).toHaveBeenCalledTimes(1);
      expect(mockPinoLogger.trace).toHaveBeenCalledTimes(1);
      warnSpy.mockRestore();
    });
  });

  describe("redact: pino paths", () => {
    it("passes DEFAULT_REDACT_PATHS to pino factory (includes headers.authorization)", () => {
      // Force a fresh constructor call so we can capture the factory args.
      vi.clearAllMocks();
      new CommonLoggerService();
      const opts = pinoFactory.__lastOptions;
      expect(opts.redact.paths).toEqual(expect.arrayContaining(["headers.authorization", "*.headers.authorization"]));
      expect(opts.redact.censor).toBe("*****");
    });

    it("merges user redactPaths with defaults", () => {
      vi.clearAllMocks();
      new CommonLoggerService({ redactPaths: ["body.cardNumber"] });
      const opts = pinoFactory.__lastOptions;
      expect(opts.redact.paths).toContain("body.cardNumber");
      expect(opts.redact.paths).toContain("headers.authorization");
    });
  });

  describe("redact: formatters.log deep key walk", () => {
    it("masks password at depth 1, leaves siblings unchanged byte-identical", () => {
      vi.clearAllMocks();
      new CommonLoggerService();
      const opts = pinoFactory.__lastOptions;
      const input = { password: "secret\\x", filename: "C:\\\\path" };
      const out = opts.formatters.log(input);
      expect(out.password).toBe("*****");
      expect(out.filename).toBe("C:\\\\path");
    });

    it("masks JWT-shaped token (with + / =) when key matches; leaves benign string at non-secret key alone", () => {
      vi.clearAllMocks();
      new CommonLoggerService();
      const opts = pinoFactory.__lastOptions;
      const jwt = "eyJhbGc.payload.AbCdEf+/=123";
      const out = opts.formatters.log({ token: jwt, label: "a+b/c=d" });
      expect(out.token).toBe("*****");
      expect(out.label).toBe("a+b/c=d");
    });

    it("masks deeply-nested object-valued secret at depth 3 without touching siblings", () => {
      vi.clearAllMocks();
      new CommonLoggerService();
      const opts = pinoFactory.__lastOptions;
      const input = { user: { credentials: { password: "x", username: "u1" } } };
      const out = opts.formatters.log(input);
      expect(out.user.credentials.password).toBe("*****");
      expect(out.user.credentials.username).toBe("u1");
    });

    it("masks user-supplied redactKeys recursively", () => {
      vi.clearAllMocks();
      new CommonLoggerService({ redactKeys: ["cardNumber"] });
      const opts = pinoFactory.__lastOptions;
      const out = opts.formatters.log({ body: { cardNumber: "4242", amount: 100 } });
      expect(out.body.cardNumber).toBe("*****");
      expect(out.body.amount).toBe(100);
    });
  });

  describe("getFileLine / functionDepth: removed", () => {
    it("getFileLine method no longer exists", () => {
      expect((service as any).getFileLine).toBeUndefined();
    });
  });

  describe("MaskingSessionService / RequestInformationService: removed", () => {
    it("setLoggerMasking method removed", () => {
      expect((service as any).setLoggerMasking).toBeUndefined();
    });

    it("requestInformationService field removed", () => {
      expect((service as any).requestInformationService).toBeUndefined();
    });

    it("maskingSessionService field removed", () => {
      expect((service as any).maskingSessionService).toBeUndefined();
    });
  });

  describe("configure(): removed", () => {
    it("configure method does not exist", () => {
      expect((service as any).configure).toBeUndefined();
    });
  });

  describe("cutOffString", () => {
    it("returns input unchanged when under maxLength", () => {
      expect(service.cutOffString("short")).toBe("short");
    });

    it("truncates when exceeding maxLength", () => {
      expect(service.cutOffString("abcdefghij", 5)).toBe("abcde ...");
    });

    it("handles empty input", () => {
      expect(service.cutOffString("")).toBe("");
    });

    it("handles null input gracefully", () => {
      expect(service.cutOffString(null as any)).toBe(null);
    });
  });

  describe("checkLevelLog", () => {
    it("delegates to pinoLogger.isLevelEnabled", () => {
      service.checkLevelLog("info");
      expect(mockPinoLogger.isLevelEnabled).toHaveBeenCalledWith("info");
    });
  });

  describe("child()", () => {
    it("returns pino child logger with bindings", () => {
      const c = service.child({ module: "x" });
      expect(c).toBeDefined();
      expect(mockPinoLogger.child).toHaveBeenCalledWith({ module: "x" });
    });
  });
});

describe("createLogger / getDefaultLogger factories", () => {
  beforeEach(() => {
    _resetDefaultLoggerForTest();
    vi.clearAllMocks();
  });

  it("createLogger() returns a new instance each call", () => {
    const a = createLogger();
    const b = createLogger();
    expect(a).not.toBe(b);
  });

  it("getDefaultLogger() returns same instance on subsequent calls", () => {
    const a = getDefaultLogger();
    const b = getDefaultLogger();
    expect(a).toBe(b);
  });

  it("getDefaultLogger(opts) after first call: warns + ignores opts", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    getDefaultLogger();
    getDefaultLogger({ redactPaths: ["x"] });
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("ignored"));
    warnSpy.mockRestore();
  });

  it("_resetDefaultLoggerForTest() clears singleton", () => {
    const a = getDefaultLogger();
    _resetDefaultLoggerForTest();
    const b = getDefaultLogger();
    expect(a).not.toBe(b);
  });
});
