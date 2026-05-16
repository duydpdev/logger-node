import { describe, it, expect, vi, beforeEach } from "vitest";

import { CommonLoggerService } from "../common-logger.service";

import { RabbitMQClientLoggerService } from "./rabbitmq-client-logger.service";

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

describe("RabbitMQClientLoggerService", () => {
  let common: CommonLoggerService;
  let service: RabbitMQClientLoggerService;
  let childLogger: any;

  beforeEach(() => {
    common = new CommonLoggerService();
    service = new RabbitMQClientLoggerService(common);
    childLogger = (service as any).pino;
  });

  it("publish calls child.info with payload raw", () => {
    const payload = { id: 1, password: "x" };
    service.publish({ exchange: "ex", routingKey: "rk", eventName: "evt", payload });
    expect(childLogger.info).toHaveBeenCalledTimes(1);
    const [params, message] = childLogger.info.mock.calls[0];
    expect(params.payload).toEqual(payload);
    expect(message).toBe("Send evt to ex");
  });
});
