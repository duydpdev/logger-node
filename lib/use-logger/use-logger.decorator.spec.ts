import { describe, it, expect, vi, beforeEach } from "vitest";

import * as commonLoggerModule from "../common-logger.service";
import { RequestContextService } from "../request-context/request-context.service";

import { UseLogger } from "./use-logger.decorator";

const mockInfo = vi.fn();
const mockWarn = vi.fn();
vi.spyOn(commonLoggerModule, "commonLogger", "get").mockReturnValue({
  info: mockInfo,
  warn: mockWarn,
} as unknown as typeof commonLoggerModule.commonLogger);

beforeEach(() => {
  mockInfo.mockClear();
  mockWarn.mockClear();
});

describe("UseLogger decorator", () => {
  describe("sync instance methods", () => {
    it("logs enter and exit for successful sync method", () => {
      @UseLogger()
      class MyService {
        greet() {
          return "hello";
        }
      }

      const svc = new MyService();
      const result = svc.greet();
      expect(result).toBe("hello");
      expect(mockInfo).toHaveBeenCalledTimes(2);
      expect(mockInfo.mock.calls[0][0]).toContain("greet call.");
      expect(mockInfo.mock.calls[1][0]).toContain("greet done.");
    });

    it("logs warn on sync method error", () => {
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
  });

  describe("async instance methods", () => {
    it("logs enter and exit for successful async method", async () => {
      @UseLogger()
      class MyService {
        async fetch() {
          return "data";
        }
      }

      const svc = new MyService();
      const result = await svc.fetch();
      expect(result).toBe("data");
      expect(mockInfo).toHaveBeenCalledTimes(2);
      expect(mockInfo.mock.calls[0][0]).toContain("fetch call.");
      expect(mockInfo.mock.calls[1][0]).toContain("fetch done.");
    });

    it("logs warn on async method rejection", async () => {
      @UseLogger()
      class MyService {
        async boom() {
          throw new Error("async-fail");
        }
      }

      const svc = new MyService();
      await expect(svc.boom()).rejects.toThrow("async-fail");
      expect(mockWarn).toHaveBeenCalledTimes(1);
      expect(mockWarn.mock.calls[0][0]).toContain("boom failed.");
      expect(mockWarn.mock.calls[0][0]).toContain("async-fail");
    });
  });

  describe("static methods", () => {
    it("logs enter and exit for static method", async () => {
      @UseLogger()
      class MyService {
        static async login() {
          return "token";
        }
      }

      const result = await MyService.login();
      expect(result).toBe("token");
      expect(mockInfo).toHaveBeenCalledTimes(2);
      expect(mockInfo.mock.calls[0][0]).toContain("login call.");
      expect(mockInfo.mock.calls[1][0]).toContain("login done.");
    });
  });

  describe("exclude option", () => {
    it("does not wrap excluded methods", () => {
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
      expect(mockInfo).not.toHaveBeenCalledWith(expect.stringContaining("skip"), expect.anything(), expect.anything());

      mockInfo.mockClear();
      svc.keep();
      expect(mockInfo).toHaveBeenCalled();
    });
  });

  describe("module option", () => {
    it("uses provided module name in log params", () => {
      @UseLogger({ module: "custom-module" })
      class MyService {
        action() {
          return 1;
        }
      }

      const svc = new MyService();
      svc.action();
      expect(mockInfo.mock.calls[0][1]).toMatchObject({ module: "custom-module" });
    });

    it("defaults to class name when module not provided", () => {
      @UseLogger()
      class FooService {
        action() {
          return 1;
        }
      }

      const svc = new FooService();
      svc.action();
      expect(mockInfo.mock.calls[0][1]).toMatchObject({ module: "FooService" });
    });
  });

  describe("rid propagation", () => {
    it("includes rid from RequestContextService in log params", () => {
      @UseLogger()
      class MyService {
        work() {
          return "ok";
        }
      }

      RequestContextService.run({ rid: "req-123" }, () => {
        const svc = new MyService();
        svc.work();
      });

      expect(mockInfo.mock.calls[0][1]).toMatchObject({ rid: "req-123" });
    });

    it("does not crash when no rid context is active", () => {
      @UseLogger()
      class MyService {
        work() {
          return "ok";
        }
      }

      const svc = new MyService();
      expect(() => svc.work()).not.toThrow();
      expect(mockInfo.mock.calls[0][1]).toMatchObject({ rid: undefined });
    });
  });
});
