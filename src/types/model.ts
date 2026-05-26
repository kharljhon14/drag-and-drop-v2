export interface Model {
  ZUID: string;
  masterZUID: string;
  parentZUID: string;
  description: string | null;
  label: string;
  metaTitle: string | null;
  metaDescription: string | null;
  metaKeywords: string | null;
  type: 'dataset' | 'templateset' | 'pageset' | 'dataset' | 'block';
  name: string;
  sort: number;
  listed: boolean;
  createdByUserZUID: string;
  updatedByUserZUID: string;
  createdAt: string;
  updatedAt: string;
}

export interface GetModelsResponse {
  data: Model[];
}

export interface ModelField {
  ZUID: string;
  name: string;
  label?: string | null;
  key?: string | null;
  type?: string | null;
  dataType?: string | null;
  data_type?: string | null;
  datatype?: string | null;
  relationalModelZUID?: string | null;
  required?: boolean | number | string;
  isRequired?: boolean | number | string;
  settings?: Record<string, unknown> | null;
  validation?: Record<string, unknown> | null;
}

export interface GetModelFieldsResponse {
  data: ModelField[];
}
