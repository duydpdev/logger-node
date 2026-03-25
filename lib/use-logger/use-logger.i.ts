export interface UseLoggerOptions {
  /** Override the module name used in log output. Defaults to the class name. */
  module?: string;
  /** Method names to skip wrapping. */
  exclude?: string[];
}
