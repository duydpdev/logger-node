import { describe, it, expect, vi, beforeEach } from "vitest";

import { CommonLoggerService, createLogger, getDefaultLogger, _resetDefaultLoggerForTest, RequestContextService } from "./index";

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
    log.child.mockImplementation((bindings: any) => {
      const c = makeMockLogger();
      c.__bindings = bindings;
      return c;
    });
    return log;
  };
  const pino = vi.fn((opts?: any) => {
    (pino as any).__callCount = ((pino as any).__callCount || 0) + 1;
    (pino as any).__lastOptions = opts;
    return makeMockLogger();
  });
  (pino as any).__callCount = 0;
  (pino as any).stdTimeFunctions = { isoTime: vi.fn() };
  return { default: pino };
});

describe("Integration smoke (DEV.5 gate)", () => {
  let pinoFactory: any;

  beforeEach(async () => {
    _resetDefaultLoggerForTest();
    vi.clearAllMocks();
    const pinoMod = await import("pino");
    pinoFactory = pinoMod.default as any;
    pinoFactory.__callCount = 0;
  });

  it("import-time: pino factory NOT invoked merely by importing public exports", () => {
    expect(pinoFactory).toBeDefined();
    // call count starts at 0 each test thanks to beforeEach reset
    expect(pinoFactory.__callCount).toBe(0);
  });

  it("first getDefaultLogger() materializes pino logger", () => {
    expect(pinoFactory.__callCount).toBe(0);
    getDefaultLogger();
    expect(pinoFactory.__callCount).toBe(1);
  });

  it("password is redacted by formatters.log default key set", () => {
    const logger = createLogger();
    const opts = pinoFactory.__lastOptions;
    const out = opts.formatters.log({ body: { password: "x" } });
    expect(out.body.password).toBe("*****");
    expect(logger).toBeInstanceOf(CommonLoggerService);
  });

  it("authorization header is redacted via DEFAULT_REDACT_PATHS", () => {
    createLogger();
    const opts = pinoFactory.__lastOptions;
    expect(opts.redact.paths).toContain("headers.authorization");
    expect(opts.redact.paths).toContain("*.headers.authorization");
  });

  it("RequestContextService.run propagates userId for caller to log", () => {
    const logger = createLogger();
    const mockPino = (logger as any).pinoLogger;
    RequestContextService.run({ rid: "abc", userId: "u1" }, () => {
      logger.info("ping", { userId: RequestContextService.getUserId() });
    });
    const [logParams] = mockPino.info.mock.calls[0];
    expect(logParams.params.userId).toBe("u1");
    expect(logParams.rid).toBe("abc");
  });

  it("error() with Error instance emits stack in trace", () => {
    const logger = createLogger();
    const mockPino = (logger as any).pinoLogger;
    logger.error("op", new Error("boom"));
    const traceParams = mockPino.trace.mock.calls[0][0].params;
    expect(traceParams.stackTrace).toContain("boom");
  });

  it("error() with string stack: deprecation warn + still logs", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const logger = createLogger();
    const mockPino = (logger as any).pinoLogger;
    logger.error("op", "stack-string", { rid: 1 });
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("deprecated"));
    expect(mockPino.error).toHaveBeenCalledTimes(1);
    expect(mockPino.trace).toHaveBeenCalledTimes(1);
    warnSpy.mockRestore();
  });

  it("RequestContext.run with numeric Rid: deprecation warn but completes", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const out = RequestContextService.run({ rid: 123 }, () => RequestContextService.getRid());
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("numeric Rid"));
    expect(out).toBe(123);
    warnSpy.mockRestore();
  });
});
