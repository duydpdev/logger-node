import { AsyncLocalStorage } from "node:async_hooks";

import { generateRid } from "../utils/helper-functions";
import type { Rid } from "../utils/service.i";

import type { RequestContext } from "./request-context.service.i";

const storage = new AsyncLocalStorage<RequestContext>();

let _numericRidWarned = false;

export class RequestContextService {
  public static run<T>(context: RequestContext, fn: () => T): T {
    if (typeof context.rid === "number" && !_numericRidWarned) {
      _numericRidWarned = true;
      console.warn("[logger] numeric Rid is deprecated — use RequestContextService.generateRid() / string");
    }
    return storage.run(context, fn);
  }

  public static getStore(): RequestContext | undefined {
    return storage.getStore();
  }

  public static getRid(): Rid | undefined {
    return storage.getStore()?.rid;
  }

  public static getUserId(): string | undefined {
    return storage.getStore()?.userId;
  }

  public static generateRid(): string {
    return generateRid();
  }
}
