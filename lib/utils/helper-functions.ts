import { ILogLevel } from "../common-logger.service.i";
// -------------------------------------------------------------

export class HelperFunctions {
  // get log level
  public static readonly getLogLevel = (logLevel: string | undefined, level: string): boolean => {
    if (!logLevel) logLevel = "info";
    const listLogLevel: ILogLevel = {
      fatal: 1,
      error: 2,
      warn: 3,
      info: 4,
      debug: 5,
      trace: 6,
    };
    return listLogLevel[logLevel.toLowerCase()] >= listLogLevel[level];
  };
}
