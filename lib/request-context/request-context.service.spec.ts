import { describe, it, expect } from "vitest";

import { RequestContextService } from "./request-context.service";

describe("RequestContextService", () => {
  describe("run / getStore / getRid", () => {
    it("should return undefined outside of run context", () => {
      expect(RequestContextService.getStore()).toBeUndefined();
      expect(RequestContextService.getRid()).toBeUndefined();
    });

    it("should provide context within run callback", () => {
      RequestContextService.run({ rid: "test-rid-1" }, () => {
        expect(RequestContextService.getStore()).toEqual({ rid: "test-rid-1" });
        expect(RequestContextService.getRid()).toBe("test-rid-1");
      });
    });

    it("should support numeric rid", () => {
      RequestContextService.run({ rid: 42 }, () => {
        expect(RequestContextService.getRid()).toBe(42);
      });
    });

    it("should return context value from run callback", () => {
      const result = RequestContextService.run({ rid: "abc" }, () => {
        return RequestContextService.getRid();
      });
      expect(result).toBe("abc");
    });

    it("should isolate contexts from nested runs", () => {
      RequestContextService.run({ rid: "outer" }, () => {
        expect(RequestContextService.getRid()).toBe("outer");

        RequestContextService.run({ rid: "inner" }, () => {
          expect(RequestContextService.getRid()).toBe("inner");
        });

        expect(RequestContextService.getRid()).toBe("outer");
      });
    });

    it("should propagate context to async callbacks", async () => {
      const result = await RequestContextService.run({ rid: "async-rid" }, async () => {
        await Promise.resolve();
        return RequestContextService.getRid();
      });
      expect(result).toBe("async-rid");
    });

    it("should not leak context outside run after completion", () => {
      RequestContextService.run({ rid: "ephemeral" }, () => {
        // no-op
      });
      expect(RequestContextService.getStore()).toBeUndefined();
    });
  });
});
