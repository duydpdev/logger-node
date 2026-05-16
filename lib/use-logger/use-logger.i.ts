import type { CommonLoggerService } from "../common-logger.service";

export interface UseLoggerOptions {
  /** Override the module name used in log output. Defaults to the class name. */
  module?: string;
  /** Method names to skip wrapping. */
  exclude?: string[];
  /** Inject a specific logger instance. Defaults to getDefaultLogger() resolved per-call. */
  logger?: CommonLoggerService;
}
