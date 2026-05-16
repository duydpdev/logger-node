import { describe, it, expect, vi, beforeEach } from "vitest";

import { CommonLoggerService } from "../common-logger.service";

import { RabbitMQInterceptorLoggerService } from "./rabbitmq-interceptor-logger.service";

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

describe("RabbitMQInterceptorLoggerService", () => {
  let common: CommonLoggerService;
  let service: RabbitMQInterceptorLoggerService;
  let childLogger: any;

  beforeEach(() => {
    common = new CommonLoggerService();
    service = new RabbitMQInterceptorLoggerService(common);
    childLogger = (service as any).pino;
  });

  it("request: child.info with payload raw + enter message", () => {
    const payload = { id: 1 };
    service.request({ rid: "abc", queue: "q1", eventName: "evt", payload });
    const [params, message] = childLogger.info.mock.calls[0];
    expect(params.payload).toEqual(payload);
    expect(message).toContain("Receive enter.");
  });

  it("response: child.info with processingTime + exit message", () => {
    service.response({ rid: "abc", queue: "q1", eventName: "evt", startTime: 0, endTime: 50 });
    const [params, message] = childLogger.info.mock.calls[0];
    expect(params.processingTime).toBe("50ms");
    expect(message).toContain("Receive exit.");
    expect(message).toContain("50ms");
  });

  it("fail: child.warn with err + Error message", () => {
    service.fail({ rid: "abc", queue: "q1", eventName: "evt", startTime: 0, endTime: 50, err: { message: "boom" } });
    const [params, message] = childLogger.warn.mock.calls[0];
    expect(params.err).toBeDefined();
    expect(message).toContain("Error: boom");
  });
});
