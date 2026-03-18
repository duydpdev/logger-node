import { describe, it, expect, beforeEach, afterEach } from "vitest";

import { RequestInformationService } from "./request-information.service";

describe("RequestInformationService", () => {
  let service: RequestInformationService;

  beforeEach(() => {
    service = new RequestInformationService();
    service.initialize();
  });

  afterEach(() => {
    service.initialize();
  });

  describe("set and get", () => {
    it("should store and retrieve request info by rid", () => {
      const result = service.set({ rid: 1, userId: "user1", accessToken: "token1" });
      expect(result.rid).toBe(1);
      expect(service.get(1).userId).toBe("user1");
      expect(service.get(1).accessToken).toBe("token1");
    });

    it("should auto-generate rid when not provided", () => {
      const result = service.set({ userId: "user2" });
      expect(result.rid).toBeGreaterThan(0);
      expect(service.get(result.rid).userId).toBe("user2");
    });

    it("should support ridPrefix for string rids", () => {
      const result = service.set({ ridPrefix: "REQ-", userId: "user3" });
      expect(String(result.rid)).toMatch(/^REQ-/);
    });
  });

  describe("get with unknown rid", () => {
    it("should return default object with just rid", () => {
      const result = service.get(999);
      expect(result).toEqual({ rid: 999 });
    });
  });

  describe("delete", () => {
    it("should remove entry from ridMap", () => {
      service.set({ rid: 5, userId: "user5" });
      service.delete(5);
      expect(service.get(5)).toEqual({ rid: 5 });
    });
  });

  describe("initialize", () => {
    it("should reset cyclic counter and ridMap", () => {
      service.set({ rid: 1, userId: "user1" });
      service.initialize();
      expect(service.get(1)).toEqual({ rid: 1 });
    });

    it("should populate from initial list", () => {
      service.initialize(0, [{ rid: 10, userId: "pre-loaded" }]);
      expect(service.get(10).userId).toBe("pre-loaded");
    });
  });

  describe("cyclic counter", () => {
    it("should reset to 1 when reaching 100000000", () => {
      service.initialize(99999998);
      const result1 = service.set({ userId: "a" });
      expect(result1.rid).toBe(99999999);
      const result2 = service.set({ userId: "b" });
      expect(result2.rid).toBe(1);
    });
  });
});
