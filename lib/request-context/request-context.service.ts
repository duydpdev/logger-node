import { AsyncLocalStorage } from "node:async_hooks";

import type { Rid } from "../utils/service.i";

import type { RequestContext } from "./request-context.service.i";

const storage = new AsyncLocalStorage<RequestContext>();

export class RequestContextService {
  public static run<T>(context: RequestContext, fn: () => T): T {
    return storage.run(context, fn);
  }

  public static getStore(): RequestContext | undefined {
    return storage.getStore();
  }

  public static getRid(): Rid | undefined {
    return storage.getStore()?.rid;
  }
}
