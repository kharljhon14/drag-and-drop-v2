export interface HeadtagResourcesResponse {
  _meta: {
    timestamp: string;
    totalResults: number;
    start: number;
    offset: number;
    limit: number;
  };
  data: HeadtagResource[];
}

export interface HeadtagResource {
  ZUID: string;
  type: 'script' | 'link' | string;
  attributes: Record<string, string>;
  resourceZUID: string;
  sort: number;
  createdByUserZUID: string;
  updatedByUserZUID: string;
  createdAt: string;
  updatedAt: string;
}
