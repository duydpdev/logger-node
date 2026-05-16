import { describe, it, expect, vi } from "vitest";

import { RequestContextService } from "./request-context.service";

describe("RequestContextService", () => {
  describe("run / getStore / getRid / getUserId", () => {
    it("returns undefined outside of run context", () => {
      expect(RequestContextService.getStore()).toBeUndefined();
      expect(RequestContextService.getRid()).toBeUndefined();
      expect(RequestContextService.getUserId()).toBeUndefined();
    });

    it("carries rid + userId within run callback", () => {
      RequestContextService.run({ rid: "test-rid-1", userId: "u1" }, () => {
        expect(RequestContextService.getStore()).toEqual({ rid: "test-rid-1", userId: "u1" });
        expect(RequestContextService.getRid()).toBe("test-rid-1");
        expect(RequestContextService.getUserId()).toBe("u1");
      });
    });

    it("supports numeric rid with deprecation warn (DEV.5 bridge)", () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      RequestContextService.run({ rid: 42 }, () => {
        expect(RequestContextService.getRid()).toBe(42);
      });
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("numeric Rid is deprecated"));
      warnSpy.mockRestore();
    });

    it("returns value from run callback", () => {
      const result = RequestContextService.run({ rid: "abc" }, () => RequestContextService.getRid());
      expect(result).toBe("abc");
    });

    it("isolates contexts in nested runs", () => {
      RequestContextService.run({ rid: "outer" }, () => {
        expect(RequestContextService.getRid()).toBe("outer");
        RequestContextService.run({ rid: "inner" }, () => {
          expect(RequestContextService.getRid()).toBe("inner");
        });
        expect(RequestContextService.getRid()).toBe("outer");
      });
    });

    it("propagates to async callbacks", async () => {
      const result = await RequestContextService.run({ rid: "async-rid" }, async () => {
        await Promise.resolve();
        return RequestContextService.getRid();
      });
      expect(result).toBe("async-rid");
    });

    it("does not leak context outside run", () => {
      RequestContextService.run({ rid: "ephemeral" }, () => {});
      expect(RequestContextService.getStore()).toBeUndefined();
    });
  });

  describe("RequestContext interface", () => {
    it("does NOT accept accessToken (RT3)", () => {
      // @ts-expect-error accessToken is not on RequestContext
      RequestContextService.run({ rid: "x", accessToken: "y" }, () => {});
    });
  });

  describe("generateRid", () => {
    it("returns RFC4122 UUID string", () => {
      const id = RequestContextService.generateRid();
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    });
  });
});
