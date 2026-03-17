import { Rid } from "../utils/service.i";

export interface RequestInfo {
  rid: Rid;
  accessToken?: string;
  userId?: string;
}

export interface SetRequestInfoParams {
  rid?: Rid;
  accessToken?: string;
  userId?: string;

  /**
   * The prefix for the rid.
   * This prefix is added before the generated rid when rid is not assigned.
   * If rid is assigned, this value is ignored.
   */
  ridPrefix?: string;
}
