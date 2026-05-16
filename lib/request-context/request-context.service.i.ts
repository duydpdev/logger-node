import type { Rid } from "../utils/service.i";

export interface RequestContext {
  rid: Rid;
  /** Optional user identifier. Passed into log params explicitly by caller — never auto-resolved. */
  userId?: string;
}
