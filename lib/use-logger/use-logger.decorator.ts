import { commonLogger } from "../common-logger.service";
import { RequestContextService } from "../request-context/request-context.service";
import { calcProcessingTime } from "../utils/helper-functions";

import type { UseLoggerOptions } from "./use-logger.i";

type AnyFn = (...args: unknown[]) => unknown;

interface ClassTarget {
  name: string;
  prototype: object;
}

function wrapMethod(moduleName: string, methodName: string, originalFn: AnyFn): AnyFn {
  return function (this: unknown, ...args: unknown[]) {
    const rid = RequestContextService.getRid();
    const logParams = { module: moduleName, rid };

    commonLogger.info(`${methodName} call.`, logParams, { functionDepth: 1 });
    const startTime = Date.now();

    let result: unknown;
    try {
      result = originalFn.apply(this, args);
    } catch (err: unknown) {
      const processingTime = calcProcessingTime(startTime, Date.now());
      const errMessage = err instanceof Error ? err.message : String(err);
      commonLogger.warn(
        `${methodName} failed. ${processingTime} ${errMessage}`,
        { ...logParams, processingTime, err },
        { functionDepth: 1 },
      );
      throw err;
    }

    if (result !== null && typeof result === "object" && typeof (result as Promise<unknown>).then === "function") {
      return (result as Promise<unknown>).then(
        (value) => {
          const processingTime = calcProcessingTime(startTime, Date.now());
          commonLogger.info(`${methodName} done. ${processingTime}`, { ...logParams, processingTime }, { functionDepth: 1 });
          return value;
        },
        (err: unknown) => {
          const processingTime = calcProcessingTime(startTime, Date.now());
          const errMessage = err instanceof Error ? err.message : String(err);
          commonLogger.warn(
            `${methodName} failed. ${processingTime} ${errMessage}`,
            { ...logParams, processingTime, err },
            { functionDepth: 1 },
          );
          throw err;
        },
      );
    }

    const processingTime = calcProcessingTime(startTime, Date.now());
    commonLogger.info(`${methodName} done. ${processingTime}`, { ...logParams, processingTime }, { functionDepth: 1 });
    return result;
  };
}

function wrapMethods(target: object, moduleName: string, exclude: string[]): void {
  for (const key of Object.getOwnPropertyNames(target)) {
    if (key === "constructor" || exclude.includes(key)) continue;
    const descriptor = Object.getOwnPropertyDescriptor(target, key);
    if (!descriptor || typeof descriptor.value !== "function") continue;
    Object.defineProperty(target, key, {
      ...descriptor,
      value: wrapMethod(moduleName, key, descriptor.value as AnyFn),
    });
  }
}

export function UseLogger(options: UseLoggerOptions = {}): (target: ClassTarget) => void {
  return (target: ClassTarget): void => {
    const moduleName = options.module ?? target.name;
    const exclude = options.exclude ?? [];

    // Wrap static methods and static arrow function properties
    wrapMethods(target as object, moduleName, exclude);

    // Wrap prototype instance methods
    wrapMethods(target.prototype, moduleName, exclude);
  };
}
