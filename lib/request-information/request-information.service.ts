import { Rid } from "..";

import { RequestInfo, SetRequestInfoParams } from "./request-information.service.i";

export class RequestInformationService {
  private static cyclic = 0;
  private static _ridMap: { [x: string]: RequestInfo } = {};
  public static get ridMap(): { [x: string]: RequestInfo } {
    return RequestInformationService._ridMap;
  }
  public static set ridMap(v: { [x: string]: RequestInfo }) {
    RequestInformationService._ridMap = v || {};
  }

  constructor() {}

  private getRid(): number {
    if (100000000 <= ++RequestInformationService.cyclic) {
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
    const rid =
      !!params.rid && Number(params.rid) > 0 ? params.rid : params.ridPrefix ? `${params.ridPrefix}${this.getRid()}` : this.getRid();
    RequestInformationService.ridMap[`${rid}`] = { rid, accessToken, userId };
    return this.get(rid);
  }

  public delete(rid: Rid): void {
    delete RequestInformationService.ridMap[`${rid}`];
  }
}
