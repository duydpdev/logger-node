import { describe, it, expect, vi, beforeEach } from "vitest";

import { RequestContextService } from "../request-context/request-context.service";
import * as loggerModule from "../common-logger.service";

import { UseLogger } from "./use-logger.decorator";

const mockInfo = vi.fn();
const mockWarn = vi.fn();
const mockCutOffString = vi.fn((s: string) => s);
const mockStringifyForLog = vi.fn((v: unknown) => JSON.stringify(v));
const fakeLogger: any = {
  info: mockInfo,
  warn: mockWarn,
  cutOffString: mockCutOffString,
  stringifyForLog: mockStringifyForLog,
};

vi.spyOn(loggerModule, "getDefaultLogger").mockReturnValue(fakeLogger);

beforeEach(() => {
  mockInfo.mockClear();
  mockWarn.mockClear();
  loggerModule._resetDefaultLoggerForTest();
});

describe("UseLogger decorator", () => {
  describe("sync instance methods", () => {
    it("logs enter and exit", () => {
      @UseLogger()
      class MyService {
        greet() {
          return "hello";
        }
      }
      const svc = new MyService();
      expect(svc.greet()).toBe("hello");
      expect(mockInfo).toHaveBeenCalledTimes(2);
      expect(mockInfo.mock.calls[0][0]).toContain("greet call.");
      expect(mockInfo.mock.calls[1][0]).toContain("greet done.");
    });

    it("logs warn on sync error", () => {
      @UseLogger()
      class MyService {
        boom() {
          throw new Error("sync-fail");
        }
      }
      const svc = new MyService();
      expect(() => svc.boom()).toThrow("sync-fail");
      expect(mockInfo).toHaveBeenCalledTimes(1);
      expect(mockWarn).toHaveBeenCalledTimes(1);
      expect(mockWarn.mock.calls[0][0]).toContain("boom failed.");
      expect(mockWarn.mock.calls[0][0]).toContain("sync-fail");
    });

    it("strips control chars from error message", () => {
      @UseLogger()
      class MyService {
        boom() {
          throw new Error("bad\x1b[31m\ntext");
        }
      }
      const svc = new MyService();
      expect(() => svc.boom()).toThrow();
      const msg = mockWarn.mock.calls[0][0];
      expect(msg).not.toContain("\x1b");
      expect(msg).not.toContain("\n");
    });
  });

  describe("async methods", () => {
    it("logs enter and exit for async success", async () => {
      @UseLogger()
      class MyService {
        async fetch() {
          return "data";
        }
      }
      const svc = new MyService();
      expect(await svc.fetch()).toBe("data");
      expect(mockInfo).toHaveBeenCalledTimes(2);
    });

    it("logs warn on async rejection", async () => {
      @UseLogger()
      class MyService {
        async boom() {
          throw new Error("async-fail");
        }
      }
      const svc = new MyService();
      await expect(svc.boom()).rejects.toThrow("async-fail");
      expect(mockWarn).toHaveBeenCalledTimes(1);
    });
  });

  describe("static methods", () => {
    it("wraps static methods", async () => {
      @UseLogger()
      class MyService {
        static async login() {
          return "token";
        }
      }
      expect(await MyService.login()).toBe("token");
      expect(mockInfo).toHaveBeenCalledTimes(2);
    });
  });

  describe("exclude option", () => {
    it("skips excluded method names", () => {
      @UseLogger({ exclude: ["skip"] })
      class MyService {
        skip() {
          return "raw";
        }
        keep() {
          return "wrapped";
        }
      }
      const svc = new MyService();
      svc.skip();
      expect(mockInfo).not.toHaveBeenCalled();
      svc.keep();
      expect(mockInfo).toHaveBeenCalled();
    });
  });

  describe("module option", () => {
    it("uses provided module name", () => {
      @UseLogger({ module: "custom-module" })
      class MyService {
        action() {
          return 1;
        }
      }
      new MyService().action();
      expect(mockInfo.mock.calls[0][1]).toMatchObject({ module: "custom-module" });
    });

    it("defaults to class name", () => {
      @UseLogger()
      class FooService {
        action() {
          return 1;
        }
      }
      new FooService().action();
      expect(mockInfo.mock.calls[0][1]).toMatchObject({ module: "FooService" });
    });
  });

  describe("rid propagation", () => {
    it("includes rid from RequestContextService", () => {
      @UseLogger()
      class MyService {
        work() {
          return "ok";
        }
      }
      RequestContextService.run({ rid: "req-123" }, () => {
        new MyService().work();
      });
      expect(mockInfo.mock.calls[0][1]).toMatchObject({ rid: "req-123" });
    });

    it("survives missing rid context", () => {
      @UseLogger()
      class MyService {
        work() {
          return "ok";
        }
      }
      expect(() => new MyService().work()).not.toThrow();
      expect(mockInfo.mock.calls[0][1]).toMatchObject({ rid: undefined });
    });
  });

  describe("args logging", () => {
    it("passes args as raw array on entry (no pre-stringify so redact can walk)", () => {
      @UseLogger()
      class MyService {
        sum(a: number, b: number) {
          return a + b;
        }
      }
      new MyService().sum(2, 3);
      expect(mockInfo.mock.calls[0][1].args).toEqual([2, 3]);
    });
  });

  describe("injected logger", () => {
    it("uses options.logger over getDefaultLogger", () => {
      const customInfo = vi.fn();
      const customLogger: any = {
        info: customInfo,
        warn: vi.fn(),
        cutOffString: (s: string) => s,
        stringifyForLog: (v: unknown) => JSON.stringify(v),
      };
      @UseLogger({ logger: customLogger })
      class MyService {
        run() {
          return 1;
        }
      }
      new MyService().run();
      expect(customInfo).toHaveBeenCalledTimes(2);
      expect(mockInfo).not.toHaveBeenCalled();
    });
  });
});
