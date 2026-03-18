import { describe, it, expect } from "vitest";

import { calcProcessingTime } from "./helper-functions";

describe("calcProcessingTime", () => {
  it("should return formatted processing time string", () => {
    expect(calcProcessingTime(1000, 1045)).toBe("45ms");
  });

  it("should return 0ms when start equals end", () => {
    expect(calcProcessingTime(500, 500)).toBe("0ms");
  });

  it("should handle large durations", () => {
    expect(calcProcessingTime(0, 123456)).toBe("123456ms");
  });
});
