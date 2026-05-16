import { randomUUID } from "node:crypto";

export function calcProcessingTime(startTime: number, endTime: number): string {
  return `${endTime - startTime}ms`;
}

export function generateRid(): string {
  return randomUUID();
}

export function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object" && "message" in err && typeof (err as { message: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  if (typeof err === "string") return err;
  if (err === null || err === undefined) return "Unknown error";
  return "Unknown error";
}

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]|\r\n|\r|\n/g;

export function stripControlChars(input: string): string {
  if (typeof input !== "string") return input;
  return input.replace(CONTROL_CHARS_RE, " ");
}

export function stripUrlQuery(url: string): string {
  if (typeof url !== "string") return url;
  // Try parsing as absolute URL — handles userinfo (user:pass@host) leaks too.
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.host}${u.pathname}`;
  } catch {
    // Relative URL or unparseable — fall back to query/hash strip.
    const qIdx = url.indexOf("?");
    const hIdx = url.indexOf("#");
    if (qIdx < 0 && hIdx < 0) return url;
    if (qIdx < 0) return url.slice(0, hIdx);
    if (hIdx < 0) return url.slice(0, qIdx);
    return url.slice(0, Math.min(qIdx, hIdx));
  }
}

export function deepRedactByKey<T>(value: T, keys: readonly string[], censor: string = "*****"): T {
  if (!keys.length) return value;
  const keySet = new Set(keys.map((k) => k.toLowerCase()));
  if (!_hasMatchingKey(value, keySet)) return value;
  return _walkRedact(value, keySet, censor) as T;
}

function _hasMatchingKey(value: unknown, keySet: Set<string>): boolean {
  if (value === null || value === undefined || typeof value !== "object") return false;
  if (Array.isArray(value)) {
    for (const item of value) {
      if (_hasMatchingKey(item, keySet)) return true;
    }
    return false;
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (keySet.has(k.toLowerCase())) return true;
    if (_hasMatchingKey(v, keySet)) return true;
  }
  return false;
}

function _walkRedact(value: unknown, keySet: Set<string>, censor: string): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => _walkRedact(item, keySet, censor));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (keySet.has(k.toLowerCase())) {
        out[k] = censor;
      } else {
        out[k] = _walkRedact(v, keySet, censor);
      }
    }
    return out;
  }
  return value;
}
