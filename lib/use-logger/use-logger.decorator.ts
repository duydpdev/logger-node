import { getDefaultLogger } from "../common-logger.service";
import type { CommonLoggerService } from "../common-logger.service";
import { RequestContextService } from "../request-context/request-context.service";
import { calcProcessingTime, stripControlChars } from "../utils/helper-functions";

import type { UseLoggerOptions } from "./use-logger.i";

type AnyFn = (...args: unknown[]) => unknown;

interface ClassTarget {
  name: string;
  prototype: object;
}

function wrapMethod(injectedLogger: CommonLoggerService | undefined, moduleName: string, methodName: string, originalFn: AnyFn): AnyFn {
  return function (this: unknown, ...args: unknown[]) {
    const logger = injectedLogger ?? getDefaultLogger();
    const rid = RequestContextService.getRid();
    // Pass args as raw array so pino redact + formatters.log walk it. Pre-stringifying
    // would bypass key-based redaction (RT1 anti-pattern).
    const baseParams = { module: moduleName, rid, args };

    logger.info(`${methodName} call.`, baseParams);
    const startTime = Date.now();

    let result: unknown;
    try {
      result = originalFn.apply(this, args);
    } catch (err: unknown) {
      const processingTime = calcProcessingTime(startTime, Date.now());
      const errMessage = stripControlChars(err instanceof Error ? err.message : String(err));
      logger.warn(`${methodName} failed. ${processingTime} ${errMessage}`, { ...baseParams, processingTime, err });
      throw err;
    }

    if (result !== null && typeof result === "object" && typeof (result as Promise<unknown>).then === "function") {
      return (result as Promise<unknown>).then(
        (value) => {
          const processingTime = calcProcessingTime(startTime, Date.now());
          logger.info(`${methodName} done. ${processingTime}`, { ...baseParams, processingTime });
          return value;
        },
        (err: unknown) => {
          const processingTime = calcProcessingTime(startTime, Date.now());
          const errMessage = stripControlChars(err instanceof Error ? err.message : String(err));
          logger.warn(`${methodName} failed. ${processingTime} ${errMessage}`, { ...baseParams, processingTime, err });
          throw err;
        },
      );
    }

    const processingTime = calcProcessingTime(startTime, Date.now());
    logger.info(`${methodName} done. ${processingTime}`, { ...baseParams, processingTime });
    return result;
  };
}

function wrapMethods(target: object, injectedLogger: CommonLoggerService | undefined, moduleName: string, exclude: string[]): void {
  for (const key of Object.getOwnPropertyNames(target)) {
    if (key === "constructor" || exclude.includes(key)) continue;
    const descriptor = Object.getOwnPropertyDescriptor(target, key);
    if (!descriptor || typeof descriptor.value !== "function") continue;
    Object.defineProperty(target, key, {
      ...descriptor,
      value: wrapMethod(injectedLogger, moduleName, key, descriptor.value as AnyFn),
    });
  }
}

export function UseLogger(options: UseLoggerOptions = {}): (target: ClassTarget) => void {
  return (target: ClassTarget): void => {
    const moduleName = options.module ?? target.name;
    const exclude = options.exclude ?? [];

    wrapMethods(target as object, options.logger, moduleName, exclude);
    wrapMethods(target.prototype, options.logger, moduleName, exclude);
  };
}
