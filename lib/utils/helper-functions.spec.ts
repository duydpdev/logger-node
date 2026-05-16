import { describe, it, expect } from "vitest";

import { calcProcessingTime, generateRid, getErrorMessage, stripControlChars, stripUrlQuery, deepRedactByKey } from "./helper-functions";

describe("calcProcessingTime", () => {
  it("returns formatted ms string", () => {
    expect(calcProcessingTime(1000, 1045)).toBe("45ms");
  });
  it("0 when equal", () => {
    expect(calcProcessingTime(500, 500)).toBe("0ms");
  });
  it("handles large", () => {
    expect(calcProcessingTime(0, 123456)).toBe("123456ms");
  });
});

describe("generateRid", () => {
  it("returns RFC4122 UUID", () => {
    expect(generateRid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  });
  it("produces distinct values", () => {
    expect(generateRid()).not.toBe(generateRid());
  });
});

describe("getErrorMessage", () => {
  it("Error → message", () => {
    expect(getErrorMessage(new Error("boom"))).toBe("boom");
  });
  it("object with message", () => {
    expect(getErrorMessage({ message: "x" })).toBe("x");
  });
  it("plain string", () => {
    expect(getErrorMessage("nope")).toBe("nope");
  });
  it("null", () => {
    expect(getErrorMessage(null)).toBe("Unknown error");
  });
  it("undefined", () => {
    expect(getErrorMessage(undefined)).toBe("Unknown error");
  });
  it("number", () => {
    expect(getErrorMessage(42)).toBe("Unknown error");
  });
});

describe("stripControlChars", () => {
  it("strips ESC + newline control chars (printable trailers remain)", () => {
    expect(stripControlChars("a\x1b[31mb\nc")).toBe("a [31mb c");
  });
  it("strips raw newline and carriage return", () => {
    expect(stripControlChars("a\nb\rc")).toBe("a b c");
  });
  it("preserves printable text", () => {
    expect(stripControlChars("hello world")).toBe("hello world");
  });
});

describe("stripUrlQuery", () => {
  it("removes query string", () => {
    expect(stripUrlQuery("https://api.example/path?token=x&id=1")).toBe("https://api.example/path");
  });
  it("removes hash on relative URL", () => {
    expect(stripUrlQuery("/path#frag")).toBe("/path");
  });
  it("removes whichever appears first (relative)", () => {
    expect(stripUrlQuery("/a#b?c")).toBe("/a");
  });
  it("returns relative input unchanged when no query/hash", () => {
    expect(stripUrlQuery("/api")).toBe("/api");
  });
  it("strips userinfo (user:pass@host) credentials", () => {
    expect(stripUrlQuery("https://user:pass@api.example/path?x=1")).toBe("https://api.example/path");
  });
  it("strips userinfo without password", () => {
    expect(stripUrlQuery("https://user@api.example/path")).toBe("https://api.example/path");
  });
});

describe("deepRedactByKey", () => {
  it("masks at depth 1 with default censor", () => {
    expect(deepRedactByKey({ password: "x" }, ["password"])).toEqual({ password: "*****" });
  });
  it("masks at depth 3, leaves siblings intact", () => {
    const out = deepRedactByKey({ user: { credentials: { password: "x", name: "u" } } }, ["password"]);
    expect(out).toEqual({ user: { credentials: { password: "*****", name: "u" } } });
  });
  it("walks arrays", () => {
    const out = deepRedactByKey([{ password: "x" }, { name: "y" }], ["password"]);
    expect(out).toEqual([{ password: "*****" }, { name: "y" }]);
  });
  it("case-insensitive key match", () => {
    const out = deepRedactByKey({ Password: "x" }, ["password"]);
    expect(out).toEqual({ Password: "*****" });
  });
  it("does not modify primitives", () => {
    expect(deepRedactByKey("plain", ["x"])).toBe("plain");
    expect(deepRedactByKey(42, ["x"])).toBe(42);
    expect(deepRedactByKey(null, ["x"])).toBe(null);
  });
  it("preserves backslash-containing non-secret values byte-identical", () => {
    const out = deepRedactByKey({ filename: "C:\\\\path", password: "x" }, ["password"]);
    expect(out.filename).toBe("C:\\\\path");
    expect(out.password).toBe("*****");
  });
});
