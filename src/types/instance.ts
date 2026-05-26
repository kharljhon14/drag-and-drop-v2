export interface InstancesResponse {
  _meta: {
    timestamp: string;
    totalResults: number;
    start: number;
    offset: number;
    limit: number;
  };
  data: Instance[];
}

export interface Instance {
  ID: number;
  ZUID: string;
  ecoID: number;
  ecoZUID: string;
  randomHashID: string;
  domain: string;
  name: string;
  planID: number;
  cancelledReason: string | null;
  createdByUserZUID: string;
  prefs: string | null;
  useTLS: boolean;
  blueprintID: number;
  blueprintZUID: string;
  requiresTwoFactor: number;
  legacy: boolean;
  screenshotURL: string;
  createdAt: string;
  updatedAt: string;
}
