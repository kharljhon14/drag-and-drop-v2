export interface MediaFilesResponse {
  data: MediaFile[];
}

export interface MediaApiResponse<T> {
  message?: string;
  status?: string;
  data: T;
  code?: number;
}

export interface MediaBin {
  id?: string;
  name?: string;
  storage_driver?: string;
  storage_name?: string;
}

export interface MediaGroup {
  id?: string;
  group_id?: string;
  name?: string;
}

export interface MediaFile {
  ZUID?: string;
  id?: string;
  group_id?: string;
  name?: string;
  title?: string;
  filename?: string;
  fileName?: string;
  path?: string;
  url?: string;
  src?: string;
  file_url?: string;
  public_url?: string;
  thumbnail?: string;
  thumbnail_url?: string;
  poster?: string;
  poster_url?: string;
  type?: string;
  mimeType?: string;
  mimetype?: string;
  file_type?: string;
  extension?: string;
  description?: string;
}
