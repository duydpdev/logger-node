/**
 * Request identifier. UUID strings are preferred. Numeric Rid is deprecated
 * (DEV.5 bridge) and will be removed at v1.0 → see RequestContextService.generateRid().
 */
export type Rid = string | number;

export interface RequestParams {
  rid?: Rid;
}

export interface ServiceParams {
  reqParams: RequestParams;
}
