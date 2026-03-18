import { Rid } from "..";

import { RequestInfo, SetRequestInfoParams } from "./request-information.service.i";

export class RequestInformationService {
  private static cyclic = 0;
  private static _ridMap: Record<string, RequestInfo> = {};
  public static get ridMap(): Record<string, RequestInfo> {
    return RequestInformationService._ridMap;
  }
  public static set ridMap(v: Record<string, RequestInfo>) {
    RequestInformationService._ridMap = v || {};
  }

  private getRid(): number {
    if (100_000_000 <= ++RequestInformationService.cyclic) {
      RequestInformationService.cyclic = 1;
    }
    return RequestInformationService.cyclic;
  }

  public initialize(cyclic = 0, list: RequestInfo[] = []): void {
    RequestInformationService.cyclic = cyclic;
    RequestInformationService.ridMap = {};
    list.forEach((v) => this.set(v));
  }

  public get(rid: Rid): RequestInfo {
    return RequestInformationService.ridMap[`${rid}`] || { rid };
  }

  public set(params: SetRequestInfoParams): RequestInfo {
    const { accessToken, userId } = params;
    let rid: Rid;

    if (params.rid !== undefined && params.rid !== null && Number(params.rid) > 0) {
      rid = params.rid;
    } else if (params.ridPrefix) {
      rid = `${params.ridPrefix}${this.getRid()}`;
    } else {
      rid = this.getRid();
    }

    RequestInformationService.ridMap[`${rid}`] = { rid, accessToken, userId };
    return this.get(rid);
  }

  public delete(rid: Rid): void {
    delete RequestInformationService.ridMap[`${rid}`];
  }
}
