export type Rid = number | string;

export interface RequestParams {
  rid?: Rid;
}

export interface ServiceParams {
  reqParams: RequestParams;
}
