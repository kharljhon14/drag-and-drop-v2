export interface ZestySettingsResponse {
  _meta: {
    timestamp: string;
    totalResults: number;
    start: number;
    offset: number;
    limit: number;
  };
  data: ZestySetting[];
}

export interface ZestySetting {
  ID: number;
  ZUID: string;
  category: string;
  key: string;
  keyFriendly: string;
  value: string;
  admin: boolean;
  parsleyAccess: boolean;
  dataType: string;
  options: string;
  tips: string;
  createdAt: string;
  updatedAt: string;
}
