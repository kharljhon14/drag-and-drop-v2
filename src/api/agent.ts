import axios, { AxiosError, type AxiosRequestConfig, type AxiosResponse } from 'axios';

import { getAuthToken } from '@/lib/utils';
import type { LoginResponse, SessionResponse, UserResponse } from '@/types/auth';
import type { HeadtagResourcesResponse } from '@/types/headtags';
import type { InstancesResponse } from '@/types/instance';
import type {
  ContentItemResponse,
  ContentItemsResponse,
  ItemPublishingsResponse
} from '@/types/item';
import type { LayoutTree } from '@/types/layout';
import type {
  MediaApiResponse,
  MediaBin,
  MediaFile,
  MediaFilesResponse,
  MediaGroup
} from '@/types/media';
import type { GetModelFieldsResponse, GetModelsResponse } from '@/types/model';
import type { InstanceUsersRolesResponse, RoleGranularsResponse, RoleResponse } from '@/types/role';
import type { ZestySettingsResponse } from '@/types/setting';
import type { ViewFileResponse, ViewFilesResponse, ViewVersionsResponse } from '@/types/view';

const responseBody = <T>(res: AxiosResponse<T>) => res.data;

axios.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;

  return config;
});

axios.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => Promise.reject(error)
);

const requests = {
  get: <T>(url: string, config?: AxiosRequestConfig) =>
    axios.get(url, config).then(responseBody<T>),
  post: <T, D>(url: string, body: D) => axios.post(url, body).then(responseBody<T>),
  put: <T, D>(url: string, body: D) => axios.put(url, body).then(responseBody<T>),
  patch: <T, D>(url: string, body: D) => axios.patch(url, body).then(responseBody<T>),
  delete: <T>(url: string) => axios.delete(url).then(responseBody<T>)
};

const auth = {
  verify: () => requests.get<SessionResponse>('https://auth.api.zesty.io/verify'),
  getUser: (zuid?: string) =>
    requests.get<UserResponse>(`https://accounts.api.zesty.io/v1/users/${zuid}`),
  login: (email: string, password: string) => {
    const formData = new FormData();
    formData.append('email', email);
    formData.append('password', password);

    return axios
      .post<LoginResponse>('https://auth.api.zesty.io/login', formData)
      .then(responseBody);
  }
};

const account = {
  getInstances: () => requests.get<InstancesResponse>('https://accounts.api.zesty.io/v1/instances'),
  getDomaines: (instanceZUID?: string) =>
    requests.get(`https://accounts.api.zesty.io/v1/instances/${instanceZUID}/domains`),
  getInstanceUsersRoles: (instanceZUID?: string) =>
    requests.get<InstanceUsersRolesResponse>(
      `https://accounts.api.zesty.io/v1/instances/${instanceZUID}/users/roles`
    ),
  getRole: (roleZUID?: string) =>
    requests.get<RoleResponse>(`https://accounts.api.zesty.io/v1/roles/${roleZUID}`),
  getRoleGranulars: (roleZUID?: string) =>
    requests.get<RoleGranularsResponse>(
      `https://accounts.api.zesty.io/v1/roles/${roleZUID}/granulars`
    )
};

const model = {
  getModels: (zuid?: string) =>
    requests.get<GetModelsResponse>(`https://${zuid}.api.zesty.io/v1/content/models`),
  getModelsByType: (zuid?: string, type?: string) =>
    requests.get<GetModelsResponse>(
      `https://${zuid}.api.zesty.io/v1/content/models/?type=${type ?? ''}`
    ),
  getModelFields: (instanceZUID?: string, modelZUID?: string) =>
    requests.get<GetModelFieldsResponse>(
      `https://${instanceZUID}.api.zesty.io/v1/content/models/${modelZUID}/fields`
    )
};

const item = {
  getItems: (instanceZUID?: string, modelZUID?: string, limit?: number, offset?: number) => {
    const params = new URLSearchParams();
    if (limit !== undefined) params.set('limit', String(limit));
    if (offset !== undefined) {
      params.set('offset', String(offset));
      params.set('start', String(offset));
      if (limit && limit > 0) {
        params.set('page', String(Math.floor(offset / limit) + 1));
      }
    }
    const query = params.toString();
    return requests.get<ContentItemsResponse>(
      `https://${instanceZUID}.api.zesty.io/v1/content/models/${modelZUID}/items${
        query ? `?${query}` : ''
      }`
    );
  },
  getItem: (instanceZUID?: string, modelZUID?: string, itemZUID?: string) =>
    requests.get<ContentItemResponse>(
      `https://${instanceZUID}.api.zesty.io/v1/content/models/${modelZUID}/items/${itemZUID}`
    ),
  getItemVersions: (instanceZUID?: string, modelZUID?: string, itemZUID?: string) =>
    requests.get<ContentItemsResponse>(
      `https://${instanceZUID}.api.zesty.io/v1/content/models/${modelZUID}/items/${itemZUID}/versions`
    ),
  getItemPublishings: (instanceZUID?: string, modelZUID?: string, itemZUID?: string) =>
    requests.get<ItemPublishingsResponse | unknown[]>(
      `https://${instanceZUID}.api.zesty.io/v1/content/models/${modelZUID}/items/${itemZUID}/publishings`
    ),
  publishItemVersion: (
    instanceZUID?: string,
    modelZUID?: string,
    itemZUID?: string,
    version?: number | null
  ) =>
    requests.post<
      ItemPublishingsResponse | unknown[],
      { version: number; publishAt: 'now'; unpublishAt: 'never' }
    >(
      `https://${instanceZUID}.api.zesty.io/v1/content/models/${modelZUID}/items/${itemZUID}/publishings`,
      {
        version: Number(version ?? 0),
        publishAt: 'now',
        unpublishAt: 'never'
      }
    ),
  createItem: (instanceZUID?: string, modelZUID?: string, body?: Record<string, unknown>) =>
    requests.post(
      `https://${instanceZUID}.api.zesty.io/v1/content/models/${modelZUID}/items`,
      body ?? {}
    ),
  patchItem: (
    instanceZUID?: string,
    modelZUID?: string,
    itemZUID?: string,
    data?: Record<string, unknown>
  ) =>
    requests.patch(
      `https://${instanceZUID}.api.zesty.io/v1/content/models/${modelZUID}/items/${itemZUID}`,
      { data: data ?? {} }
    )
};

const views = {
  getViews: (instanceZUID?: string, status: 'dev' | 'live' = 'dev') =>
    requests.get<ViewFilesResponse>(
      `https://${instanceZUID}.api.zesty.io/v1/web/views?status=${status}`
    ),
  getView: (instanceZUID?: string, viewZUID?: string, status?: 'dev' | 'live') =>
    requests.get<ViewFileResponse>(
      `https://${instanceZUID}.api.zesty.io/v1/web/views/${viewZUID}${
        status ? `?status=${status}` : ''
      }`
    ),
  getViewVersions: (instanceZUID: string, viewZUID: string) =>
    requests.get<ViewVersionsResponse>(
      `https://${instanceZUID}.api.zesty.io/v1/web/views/${viewZUID}/versions`
    ),
  getViewVersion: (instanceZUID: string, viewZUID: string, version: number) =>
    requests.get<ViewFileResponse>(
      `https://${instanceZUID}.api.zesty.io/v1/web/views/${viewZUID}/versions/${version}`
    ),
  createView: (instanceZUID: string, fileName: string, code: string, type = 'ajax-json') =>
    requests.post(`https://${instanceZUID}.api.zesty.io/v1/web/views`, { fileName, code, type }),
  updateView: (instanceZUID: string, viewZUID: string, code: string) =>
    requests.put(`https://${instanceZUID}.api.zesty.io/v1/web/views/${viewZUID}`, { code }),
  deleteView: (instanceZUID: string, viewZUID: string) =>
    requests.delete(`https://${instanceZUID}.api.zesty.io/v1/web/views/${viewZUID}`),
  publishView: (instanceZUID: string, viewZUID: string, code: string, version?: number) => {
    const versionSuffix = version ? `/versions/${version}` : '';
    return requests.post(
      `https://${instanceZUID}.api.zesty.io/v1/web/views/${viewZUID}${versionSuffix}?action=publish`,
      { code }
    );
  }
};

const instance = {
  getHeadtags: (instanceZUID?: string) =>
    requests.get<HeadtagResourcesResponse>(`https://${instanceZUID}.api.zesty.io/v1/web/headtags`),
  getSiteFile: (url: string) => requests.get<string>(url)
};

const settings = {
  getSettings: (instanceZUID?: string) =>
    requests.get<ZestySettingsResponse>(`https://${instanceZUID}.api.zesty.io/v1/env/settings`)
};

const blocks = {
  getBlock: <T = LayoutTree>(url: string, config?: AxiosRequestConfig) =>
    requests.get<T>(url, config),
  getBlockFile: (url: string, config?: AxiosRequestConfig) => requests.get<string>(url, config)
};

const media = {
  getFiles: (binZuid: string) =>
    requests.get<MediaFilesResponse>(
      `https://media-manager.api.zesty.io/media-manager-service/bin/${binZuid}/files`
    ),
  getBin: (binZuid: string) =>
    requests.get<MediaApiResponse<MediaBin[]>>(
      `https://media-manager.api.zesty.io/media-manager-service/bin/${binZuid}`
    ),
  getGroups: (binZuid: string) =>
    requests.get<MediaApiResponse<MediaGroup[]>>(
      `https://media-manager.api.zesty.io/media-manager-service/bin/${binZuid}/groups`
    ),
  uploadFileAsset: (provider: string, bucketName: string, body: FormData) => {
    const encodedProvider = encodeURIComponent(provider);
    const encodedBucketName = encodeURIComponent(bucketName);
    const url = new URL(
      `https://media-storage.api.zesty.io/upload/${encodedProvider}/${encodedBucketName}`
    );
    // Keep explicit params for compatibility with current API docs.
    url.searchParams.set('provider', provider);
    url.searchParams.set('bucket_name', bucketName);

    return requests.post<MediaApiResponse<MediaFile[]>, FormData>(url.toString(), body);
  }
};

const generic = {
  get: <T>(url: string) => requests.get<T>(url)
};

const agent = {
  auth,
  account,
  model,
  item,
  views,
  blocks,
  media,
  instance,
  settings,
  generic
};

export default agent;
