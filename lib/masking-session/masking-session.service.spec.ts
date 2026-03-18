import { describe, it, expect, beforeEach } from "vitest";

import { MaskingSessionService } from "./masking-session.service";

describe("MaskingSessionService", () => {
  let service: MaskingSessionService;

  beforeEach(() => {
    service = new MaskingSessionService();
  });

  describe("setMasking", () => {
    it("should store key names for masking", () => {
      service.setMasking(["password", "token"]);
      expect(service.maskingSessionMap).toEqual(["password", "token"]);
    });

    it("should exclude 'body' from masking keys", () => {
      service.setMasking(["password", "body", "token"]);
      expect(service.maskingSessionMap).toEqual(["password", "token"]);
    });

    it("should exclude 'body' case-insensitively", () => {
      service.setMasking(["Body", "BODY", "password"]);
      expect(service.maskingSessionMap).toEqual(["password"]);
    });

    it("should default to empty array", () => {
      service.setMasking();
      expect(service.maskingSessionMap).toEqual([]);
    });
  });

  describe("getMasking", () => {
    it("should return params unchanged when no masking keys set", () => {
      const params = { password: "secret", name: "John" };
      expect(service.getMasking(params)).toEqual(params);
    });

    it("should mask matching keys with *****", () => {
      service.setMasking(["password"]);
      const result = service.getMasking({ password: "secret", name: "John" });
      expect(result.password).toBe("*****");
      expect(result.name).toBe("John");
    });

    it("should return empty object unchanged", () => {
      service.setMasking(["password"]);
      expect(service.getMasking({})).toEqual({});
    });

    it("should return non-object params unchanged", () => {
      expect(service.getMasking("string")).toBe("string");
      expect(service.getMasking(123)).toBe(123);
    });

    it("should return non-object params unchanged when masking keys are set", () => {
      service.setMasking(["password"]);
      expect(service.getMasking("plainstring")).toBe("plainstring");
    });

    it("should not mask key with object value", () => {
      service.setMasking(["password"]);
      const result = service.getMasking({ password: { nested: "value" }, name: "John" });
      expect(result.password).toEqual({ nested: "value" });
      expect(result.name).toBe("John");
    });

    it("should mask nested JSON string values (key=value form)", () => {
      service.setMasking(["password"]);
      const result = service.getMasking({ data: '{"password=secret"}' });
      expect(result.data).toContain("*****");
    });

    it("should mask nested JSON string values (key: value form)", () => {
      service.setMasking(["password"]);
      const result = service.getMasking({ data: '{"password":"secret","name":"John"}' });
      expect(result.data).toContain("*****");
      expect(result.data).toContain("John");
      expect(result.data).not.toContain("secret");
    });
  });

  describe("isObject", () => {
    it("should return true for objects", () => {
      expect(service.isObject({})).toBe(true);
      expect(service.isObject([])).toBe(true);
    });

    it("should return false for primitives", () => {
      expect(service.isObject("string")).toBe(false);
      expect(service.isObject(123)).toBe(false);
      expect(service.isObject(null)).toBe(false);
    });
  });
});
