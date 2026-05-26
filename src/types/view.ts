export interface ViewFilesResponse {
  _meta: {
    timestamp: string;
    totalResults: number;
    start: number;
    offset: number;
    limit: number;
  };
  data: ViewFile[];
}

export interface ViewFileResponse {
  data: ViewFile;
}

export interface ViewFile {
  ZUID: string;
  status: string;
  contentModelZUID: string | null;
  contentModelType: string | null;
  code: string;
  type: string;
  active: number;
  fileName: string;
  customZNode: number;
  template: number;
  lastEditedID: number;
  module: number;
  plugin: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ViewVersion {
  ZUID: string;
  version: number;
  updatedAt: string;
  createdAt?: string;
  fileName?: string;
}

export interface ViewVersionsResponse {
  _meta: {
    timestamp: string;
    totalResults: number;
    start: number;
    offset: number;
    limit: number;
  };
  data: ViewVersion[];
}
