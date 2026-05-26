import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  Save,
  Trash2
} from 'lucide-react';
import {
  type ChangeEvent,
  memo,
  type PropsWithChildren,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';

import agent from '@/api/agent';
import type { DataElement } from '@/const';
import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useGetBlockVariants } from '@/hooks/api/blocks/use-get-block-variants';
import { useGetBlocks } from '@/hooks/api/blocks/use-get-blocks';
import { useCreateItem } from '@/hooks/api/items/use-create-item';
import { useCurrentItem } from '@/hooks/api/items/use-current-item';
import { useGetItems } from '@/hooks/api/items/use-get-items';
import { useUpdateItem } from '@/hooks/api/items/use-update-item';
import { useGetMediaElements } from '@/hooks/api/media/use-get-media-elements';
import {
  resolveUploadedMediaLabel,
  resolveUploadedMediaUrl,
  useUploadMediaFile
} from '@/hooks/api/media/use-upload-media-file';
import { useCurrentModel } from '@/hooks/api/models/use-current-model';
import { useGetModelFields } from '@/hooks/api/models/use-get-model-fields';
import { useGetModels } from '@/hooks/api/models/use-get-models';
import { usePreviewKey } from '@/hooks/api/settings/use-get-preview-key';
import { useMemberAccess } from '@/hooks/api/staff/use-member-access';
import { useBlockUpdateStatus } from '@/hooks/drag-and-drop/use-block-update-status';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { useDraggableBlocks } from '@/hooks/drag-and-drop/use-draggable-blocks';
import { appToast } from '@/hooks/use-app-toast';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { buildBlockHtml, buildBlockParsley, parseBlockParsley } from '@/lib/block-variants';
import { shouldIgnoreDragStart } from '@/lib/drag-and-drop';
import { buildParsleyPreviewKey, fetchParsleyPreview } from '@/lib/parsley-preview';
import { cn } from '@/lib/utils';
import { getWebengineUrl } from '@/lib/webengine';
import type { ContentItem, ContentItemsResponse, ItemPublishing } from '@/types/item';
import type { ModelField } from '@/types/model';

import { Button } from '../ui/button';
import { ButtonGroup } from '../ui/button-group';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '../ui/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { PropertiesSection } from '../ui/properties-section';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Sheet, SheetContent, sheetPanelClass } from '../ui/sheet';
import { Textarea } from '../ui/textarea';
import { MediaLibraryPicker } from './media-library-picker';

interface Props extends PropsWithChildren {
  elementId: string;
  label?: string;
  mode?: 'canvas' | 'panel';
}

const PREFERRED_FIELD_KEYS = ['name', 'title', 'label', 'meta_title', 'metaTitle'];
const VARIANT_NAME_KEYS = [
  'variant_name',
  'variantName',
  'variant',
  'display_name',
  'displayName',
  'block_name',
  'blockName',
  ...PREFERRED_FIELD_KEYS
];
const LONG_TEXT_TYPES = new Set([
  'textarea',
  'wysiwyg',
  'wysiwyg_basic',
  'wysiwyg_advanced',
  'article_writer',
  'rich',
  'richtext',
  'markdown'
]);
const IMAGE_TYPES = new Set(['image', 'images']);
const INTERNAL_LINK_TYPES = new Set(['internal_link', 'internal link', 'internal-link']);
const EXTERNAL_LINK_TYPES = new Set([
  'url',
  'uri',
  'link',
  'external_link',
  'external link',
  'external-link',
  'hyperlink',
  'website'
]);
const DATE_TYPES = new Set(['date']);
const DATETIME_TYPES = new Set(['datetime', 'date_time', 'datetime_local', 'datetime-local']);
const INTERNAL_LINK_MODEL_ALL = '__all_models__';
const RELATION_MULTI_HINTS = ['many', 'multi'];
const SELECTED_PROPERTY_STORAGE_KEY = 'tsa:lastItemListSearch';
const RELATION_PLACEHOLDER_IMAGE = '/images/images-placeholder.jpg';
const INTERNAL_LINK_PAGE_SIZE = 100;
const INTERNAL_LINK_MAX_MODEL_PAGES = 100;
const INTERNAL_LINK_MODEL_BATCH_SIZE = 4;
const RESPONSE_MANAGED_FIELD_KEYS = new Set(['ogimage']);
const BLOCK_PLACEHOLDER_SRC = '/images/blockPlaceholder.png';
const BLOCK_PREVIEW_SECRET = 'tsasecret123';
const BLOCK_SCREENSHOT_ENDPOINT =
  'https://us-central1-zesty-prod.cloudfunctions.net/createScreenshot';
const BLOCK_SCREENSHOT_BUCKET = 'zesty-prod-instance-screenshots';
const BLOCK_SCREENSHOT_WIDTH = 1280;
const BLOCK_SCREENSHOT_HEIGHT = 720;
export const EMPTY_VARIANT_PLACEHOLDER_HTML =
  '<div style="border:1px dashed rgba(148,163,184,0.8);padding:16px;border-radius:12px;background:rgba(15,23,42,0.04);color:#64748b;font-size:14px;line-height:1.4;">No variants are available for this property yet. Create one to start designing this block.</div>';
export const SELECT_VARIANT_PLACEHOLDER_HTML =
  '<div style="border:1px dashed rgba(148,163,184,0.8);padding:16px;border-radius:12px;background:rgba(15,23,42,0.04);color:#64748b;font-size:14px;line-height:1.4;">Select a variant for this property to start designing this block.</div>';
export const REQUIRED_FIELDS_PLACEHOLDER_HTML =
  '<div style="border:1px dashed rgba(148,163,184,0.8);padding:16px;border-radius:12px;background:rgba(15,23,42,0.04);color:#64748b;font-size:14px;line-height:1.4;">Fill out the required fields to render the block.</div>';
export const isVariantPlaceholderHtml = (value?: string | null) =>
  value === EMPTY_VARIANT_PLACEHOLDER_HTML ||
  value === SELECT_VARIANT_PLACEHOLDER_HTML ||
  value === REQUIRED_FIELDS_PLACEHOLDER_HTML;
const VARIANT_FILTER_ALL = '__all__';
const FIELD_FILTER_ALL = 'all';
const FIELD_FILTER_REQUIRED = 'required';
const FIELD_FILTER_MISSING = 'missing';
const FIELD_FILTER_CHANGED = 'changed';
const FIELD_FILTER_RELATIONAL = 'relational';
const FIELD_FILTER_INTERNAL_LINK = 'internal-link';
const FIELD_FILTER_EXTERNAL_LINK = 'external-link';
const FIELD_FILTER_MEDIA = 'media';
const RELATION_PAGE_SIZE = 100;
const PROPERTY_MODEL_ZUIDS = {
  territory: '6-deab97cfd9-wb5km4',
  division: '6-acb19a94bd-4q8ftj',
  location: '6-b4c9aba69c-h2nqvm'
} as const;

const normalizePublishingsPayload = (payload: unknown): ItemPublishing[] => {
  if (Array.isArray(payload)) return payload as ItemPublishing[];
  if (!payload || typeof payload !== 'object') return [];
  const wrapped = payload as { data?: unknown };
  return Array.isArray(wrapped.data) ? (wrapped.data as ItemPublishing[]) : [];
};

const resolvePublishingVersion = (entry?: ItemPublishing | null) => {
  if (!entry) return null;
  const raw = entry.version;
  const value = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(value) ? value : null;
};

const isPublishingActive = (entry?: ItemPublishing | null) =>
  Boolean(entry?._active === true || entry?.active === true);

const normalizeFieldKey = (fieldKey?: string | null) => String(fieldKey ?? '').trim();
const normalizeFieldLabel = (fieldLabel?: string | null, fieldKey?: string | null) =>
  String(fieldLabel ?? fieldKey ?? '').trim();
const normalizeFieldType = (fieldType?: string | null) =>
  String(fieldType ?? '')
    .trim()
    .toLowerCase();
const formatFieldTypeLabel = (type: string) =>
  type
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
const normalizeKeyLoose = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
const isResponseManagedFieldKey = (key?: string | null) =>
  RESPONSE_MANAGED_FIELD_KEYS.has(normalizeKeyLoose(String(key ?? '')));
const parseSelectedProperty = () => {
  if (typeof window === 'undefined') return null;
  const stored = window.sessionStorage.getItem(SELECTED_PROPERTY_STORAGE_KEY);
  if (!stored) return null;
  const params = new URLSearchParams(stored.startsWith('?') ? stored.slice(1) : stored);
  const scopeParam = params.get('scope');
  const locationParam = params.get('location');
  if (!locationParam) return null;
  const scope: 'location' | 'division' | 'territory' =
    scopeParam === 'division' || scopeParam === 'territory' ? scopeParam : 'location';
  const modelZuid = PROPERTY_MODEL_ZUIDS[scope];
  return {
    scope,
    modelZuid,
    itemZuid: locationParam
  };
};
const getUnavailablePropertyLabel = (scope?: 'location' | 'division' | 'territory' | null) => {
  if (!scope) return 'Unavailable property';
  return `Unavailable ${scope}`;
};
const getFieldKey = (field: ModelField) =>
  normalizeFieldKey(field.key ?? field.name ?? field.label);
const getRelationalModelZuid = (field: ModelField): string | null =>
  (field.relationalModelZUID as string | null | undefined) ??
  ((field as { relationshipModelZUID?: string | null }).relationshipModelZUID as
    | string
    | null
    | undefined) ??
  ((field as { relationship_model_zuid?: string | null }).relationship_model_zuid as
    | string
    | null
    | undefined) ??
  ((field as { relatedModelZUID?: string | null }).relatedModelZUID as string | null | undefined) ??
  ((field as { related_model_zuid?: string | null }).related_model_zuid as
    | string
    | null
    | undefined) ??
  (field.settings?.relationalModelZUID as string | null | undefined) ??
  (field.settings?.relational_model_zuid as string | null | undefined) ??
  (field.settings?.relatedModelZUID as string | null | undefined) ??
  (field.settings?.related_model_zuid as string | null | undefined) ??
  (field.settings?.relationshipModelZUID as string | null | undefined) ??
  (field.settings?.relationship_model_zuid as string | null | undefined) ??
  null;
const getRelationshipType = (field: ModelField) =>
  String(
    field.settings?.relationshipType ??
      field.settings?.relationship_type ??
      field.settings?.relationship ??
      field.type ??
      field.dataType ??
      field.data_type ??
      field.datatype ??
      ''
  )
    .trim()
    .toLowerCase();
const isMultiRelationField = (field: ModelField) => {
  const relationType = getRelationshipType(field);
  const multiFlag =
    field.settings?.multiple ??
    field.settings?.multi ??
    field.settings?.multiSelect ??
    field.settings?.allowMultiple ??
    field.settings?.isMulti;
  return (
    isTruthyValue(multiFlag) || RELATION_MULTI_HINTS.some((hint) => relationType.includes(hint))
  );
};
const getPrimaryFieldKey = (availableFields: ModelField[]) => {
  const candidateKeys = VARIANT_NAME_KEYS.map(normalizeKeyLoose);
  const normalizedFields = availableFields.map((field) => ({
    key: getFieldKey(field),
    normalizedKey: normalizeKeyLoose(getFieldKey(field)),
    type: normalizeFieldType(field.type ?? field.dataType ?? field.data_type ?? field.datatype)
  }));

  for (const candidate of VARIANT_NAME_KEYS) {
    const match = normalizedFields.find((field) => field.key === candidate);
    if (match?.key) return match.key;
  }

  for (const normalizedCandidate of candidateKeys) {
    const match = normalizedFields.find((field) => field.normalizedKey === normalizedCandidate);
    if (match?.key) return match.key;
  }

  const labelMatch = availableFields.find((field) => {
    const label = normalizeFieldLabel(field.label, field.name ?? field.key).toLowerCase();
    return label.includes('variant') && label.includes('name');
  });
  if (labelMatch) {
    const key = getFieldKey(labelMatch);
    if (key) return key;
  }

  const textField = normalizedFields.find(
    (field) =>
      field.key &&
      ['text', 'textarea', 'wysiwyg', 'wysiwyg_basic', 'wysiwyg_advanced'].includes(field.type)
  );
  return textField?.key ?? normalizedFields.find((field) => field.key)?.key ?? '';
};
const resolveVariantLabel = (variant: ContentItem) =>
  variant.web?.metaTitle || variant.meta?.ZUID || 'Untitled variant';
const resolveItemLabel = (item: ContentItem) => {
  const data = item.data as unknown as Record<string, unknown> | undefined;
  const fallback =
    data?.name ??
    data?.title ??
    data?.label ??
    data?.meta_title ??
    data?.metaTitle ??
    item.web?.metaTitle ??
    item.meta?.ZUID;
  return String(fallback ?? 'Untitled item');
};
const resolveCurrentItemLabel = (item?: { name?: string | null; zuid?: string | null }) =>
  String(item?.name ?? item?.zuid ?? 'Untitled item');
const resolveItemMetaDescription = (item: ContentItem) => {
  const data = item.data as unknown as Record<string, unknown> | undefined;
  const raw =
    item.web?.metaDescription ??
    data?.meta_description ??
    data?.metaDescription ??
    data?.meta_desc ??
    data?.description ??
    data?.summary;
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'string') return raw.trim();
  if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw);
  return '';
};
const resolveItemMetaKeywords = (item: ContentItem) => {
  const data = item.data as unknown as Record<string, unknown> | undefined;
  const raw = item.web?.metaKeywords ?? data?.meta_keywords ?? data?.metaKeywords ?? data?.keywords;
  if (raw === null || raw === undefined) return '';
  if (Array.isArray(raw)) {
    return raw
      .map((entry) => String(entry ?? '').trim())
      .filter(Boolean)
      .join(' ');
  }
  if (typeof raw === 'string') return raw.trim();
  if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw);
  return '';
};
const buildItemSearchText = (item: ContentItem, options?: { includePath?: boolean }) => {
  const path = options?.includePath ? normalizeInternalLinkPath(item.web?.path) : '';
  return [
    item.meta?.ZUID ?? '',
    item.web?.metaTitle ?? '',
    resolveItemLabel(item),
    resolveItemMetaDescription(item),
    resolveItemMetaKeywords(item),
    path
  ]
    .map((value) => String(value ?? '').trim())
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
};
const resolveRelationDescription = (item: ContentItem, isInternalLink: boolean) => {
  if (isInternalLink) {
    const path = normalizeInternalLinkPath(item.web?.path);
    if (path) return path;
  }
  return resolveItemMetaDescription(item);
};
const resolveItemUpdatedAt = (item: ContentItem) =>
  item.web?.updatedAt ?? item.meta?.updatedAt ?? item.meta?.createdAt ?? '';
const resolveItemVersion = (item?: ContentItem | null) => {
  if (!item) return null;
  const candidate = item.web?.version ?? item.meta?.version;
  if (typeof candidate === 'number' && Number.isFinite(candidate)) return candidate;
  const parsed = Number(candidate);
  return Number.isFinite(parsed) ? parsed : null;
};
const resolveItemCreatedBy = (item: ContentItem) =>
  item.meta?.createdByUserZUID ?? item.web?.createdByUserZUID ?? '';
const buildBlockPreviewUrl = (
  randomHash: string,
  blockName: string,
  variantZuid: string,
  version: number | null
) => {
  if (!randomHash || !blockName || !variantZuid || version === null) return '';
  const base = getWebengineUrl(randomHash, `/-/block/${encodeURIComponent(blockName)}.html`);
  if (!base) return '';
  const url = new URL(base);
  url.searchParams.set('variant', variantZuid);
  url.searchParams.set('version', String(version));
  url.searchParams.set('zpw', BLOCK_PREVIEW_SECRET);
  url.searchParams.set('_bypassError', 'true');
  url.searchParams.set('preview', 'global');
  return url.toString();
};
const buildBlockScreenshotUrl = (blockPreviewUrl: string) => {
  if (!blockPreviewUrl) return '';
  const url = new URL(BLOCK_SCREENSHOT_ENDPOINT);
  url.searchParams.set('bucket', BLOCK_SCREENSHOT_BUCKET);
  url.searchParams.set('url', blockPreviewUrl);
  url.searchParams.set('w', String(BLOCK_SCREENSHOT_WIDTH));
  url.searchParams.set('h', String(BLOCK_SCREENSHOT_HEIGHT));
  return url.toString();
};
const extractScreenshotUrl = (payload: unknown) => {
  if (!payload || typeof payload !== 'object') return '';
  const data = payload as Record<string, unknown>;
  const direct =
    (typeof data.url === 'string' ? data.url : null) ??
    (typeof data.imageUrl === 'string' ? data.imageUrl : null) ??
    (typeof data.screenshotUrl === 'string' ? data.screenshotUrl : null) ??
    (typeof data.publicUrl === 'string' ? data.publicUrl : null) ??
    (typeof data.location === 'string' ? data.location : null);
  if (direct) return direct;
  const nested = data.data as Record<string, unknown> | undefined;
  if (!nested) return '';
  return (
    (typeof nested.url === 'string' ? nested.url : null) ??
    (typeof nested.imageUrl === 'string' ? nested.imageUrl : null) ??
    (typeof nested.screenshotUrl === 'string' ? nested.screenshotUrl : null) ??
    (typeof nested.publicUrl === 'string' ? nested.publicUrl : null) ??
    ''
  );
};
const resolveUserLabel = (user?: {
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
}) => {
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  if (name) return name;
  return 'Unknown';
};
const formatDateTime = (value?: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
};
const resolveImageValue = (raw: unknown) => {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return resolveImageValue(JSON.parse(trimmed));
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const url =
      (obj.url as string | undefined) ??
      (obj.src as string | undefined) ??
      (obj.file_url as string | undefined) ??
      (obj.public_url as string | undefined) ??
      (obj.path as string | undefined);
    if (url) return url;
    const id =
      (obj.ZUID as string | undefined) ??
      (obj.zuid as string | undefined) ??
      (obj.id as string | undefined) ??
      (obj.mediaZUID as string | undefined) ??
      (obj.media_zuid as string | undefined);
    return id ?? null;
  }
  return null;
};
const resolveOgImageUrl = (item: ContentItem, mediaMap?: Map<string, string>) => {
  const raw = (item.data as unknown as Record<string, unknown> | undefined)?.og_image;
  const value = resolveImageValue(raw);
  if (!value) return null;
  if (value.startsWith('http://') || value.startsWith('https://')) return value;
  if (value.startsWith('//')) return `https:${value}`;
  if (value.startsWith('/')) return value;
  return mediaMap?.get(value) ?? null;
};

type FieldDescriptor = {
  id: string;
  keyText: string;
  labelText: string;
  descriptionText: string;
  rawType: string;
  typeLabel: string;
  isLongText: boolean;
  isImage: boolean;
  isExternalLink: boolean;
  isYesNo: boolean;
  dateInputType: 'date' | 'datetime-local' | null;
  inputType: string;
  isRequired: boolean;
  isRelational: boolean;
  isInternalLink: boolean;
  relationalModelZuid: string | null;
  isMultiRelation: boolean;
  relationshipType: string;
  isOneToRelation: boolean;
};

type FieldValue = string | string[];

type FieldRowProps = {
  descriptor: FieldDescriptor;
  value: FieldValue;
  initialValue: FieldValue;
  onChange: (key: string, value: FieldValue) => void;
  onOpenMedia: (key: string) => void;
  instanceZuid?: string;
  mediaPreviewMap?: Map<string, string>;
  disabled?: boolean;
  errorMessage?: string;
  selectedProperty?: {
    scope: 'territory' | 'division' | 'location';
    modelZuid: string;
    itemZuid: string;
  } | null;
};

const isTruthyValue = (value: unknown) =>
  value === true || value === 1 || value === '1' || value === 'true';
const normalizeYesNoType = (value: string) => value.replace(/[^a-z0-9]/g, '');
const isYesNoFieldType = (value: string) => {
  const normalized = normalizeYesNoType(value);
  return (
    normalized === 'yesno' ||
    normalized === 'boolean' ||
    normalized === 'bool' ||
    normalized === 'truefalse'
  );
};
const normalizeRelationType = (value: string) => value.replace(/[^a-z]/g, '');
const isInternalLinkFieldType = (value: string) => INTERNAL_LINK_TYPES.has(value.trim());
const isExternalLinkFieldType = (value: string) => EXTERNAL_LINK_TYPES.has(value.trim());
const resolveDateInputType = (value: string): 'date' | 'datetime-local' | null => {
  const normalized = value.trim();
  if (DATE_TYPES.has(normalized)) return 'date';
  if (DATETIME_TYPES.has(normalized)) return 'datetime-local';
  return null;
};
const pad2 = (value: number) => String(value).padStart(2, '0');
const normalizeDateFieldValue = (value: unknown, inputType: 'date' | 'datetime-local') => {
  const raw = String(value ?? '').trim();
  if (!raw) return '';

  if (inputType === 'date') {
    const dateMatch = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    if (dateMatch?.[1]) return dateMatch[1];
    const parsedDate = new Date(raw);
    if (!Number.isNaN(parsedDate.getTime())) {
      return `${parsedDate.getUTCFullYear()}-${pad2(parsedDate.getUTCMonth() + 1)}-${pad2(parsedDate.getUTCDate())}`;
    }
    return '';
  }

  const datetimeMatch = raw.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/);
  if (datetimeMatch?.[1]) return datetimeMatch[1];
  const dateOnlyMatch = raw.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (dateOnlyMatch?.[1]) return `${dateOnlyMatch[1]}T00:00`;
  const parsedDate = new Date(raw);
  if (!Number.isNaN(parsedDate.getTime())) {
    return `${parsedDate.getFullYear()}-${pad2(parsedDate.getMonth() + 1)}-${pad2(parsedDate.getDate())}T${pad2(parsedDate.getHours())}:${pad2(parsedDate.getMinutes())}`;
  }
  return '';
};
const isOneToRelationType = (value: string) => {
  const normalized = normalizeRelationType(value);
  return normalized === 'onetoone' || normalized === 'onetomany';
};
const normalizeInternalLinkPath = (value?: string | null) => {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return '';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
};
const isInternalLinkItem = (item: ContentItem) =>
  Boolean(normalizeInternalLinkPath(item.web?.path));
const buildEmptyItemsResponse = (): ContentItemsResponse => ({
  data: [],
  _meta: {
    timestamp: new Date().toISOString(),
    totalResults: 0,
    start: 0,
    offset: 0,
    limit: INTERNAL_LINK_PAGE_SIZE
  }
});
const fetchInternalLinkItems = async (instanceZuid: string): Promise<ContentItemsResponse> => {
  const modelsResponse = await agent.model.getModels(instanceZuid);
  const candidateModels = (modelsResponse.data ?? []).filter((model) => model.type !== 'block');
  if (candidateModels.length === 0) return buildEmptyItemsResponse();

  const itemMap = new Map<string, ContentItem>();
  const fetchModelItems = async (modelZuid: string) => {
    let offset = 0;
    let page = 0;
    let keepLoading = true;
    while (keepLoading && page < INTERNAL_LINK_MAX_MODEL_PAGES) {
      const response = await agent.item.getItems(
        instanceZuid,
        modelZuid,
        INTERNAL_LINK_PAGE_SIZE,
        offset
      );
      const items = response.data ?? [];
      items.forEach((item) => {
        const id = item.meta?.ZUID;
        if (!id) return;
        if (!isInternalLinkItem(item)) return;
        itemMap.set(id, item);
      });
      const pageSize = response._meta?.limit ?? INTERNAL_LINK_PAGE_SIZE;
      const total = response._meta?.totalResults ?? items.length;
      offset += pageSize;
      page += 1;
      keepLoading = items.length >= pageSize && offset < total;
    }
  };

  for (let index = 0; index < candidateModels.length; index += INTERNAL_LINK_MODEL_BATCH_SIZE) {
    const batch = candidateModels.slice(index, index + INTERNAL_LINK_MODEL_BATCH_SIZE);
    await Promise.allSettled(batch.map((model) => fetchModelItems(model.ZUID)));
  }

  const data = Array.from(itemMap.values()).sort((a, b) => {
    const pathA = normalizeInternalLinkPath(a.web?.path).toLowerCase();
    const pathB = normalizeInternalLinkPath(b.web?.path).toLowerCase();
    if (pathA && pathB && pathA !== pathB) return pathA.localeCompare(pathB);
    return resolveItemLabel(a).localeCompare(resolveItemLabel(b));
  });

  return {
    data,
    _meta: {
      timestamp: new Date().toISOString(),
      totalResults: data.length,
      start: 0,
      offset: 0,
      limit: data.length || INTERNAL_LINK_PAGE_SIZE
    }
  };
};
const parseRelationalValue = (value: unknown) => {
  if (Array.isArray(value)) {
    return value.map((entry) => String(entry)).filter(Boolean);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((entry) => String(entry)).filter(Boolean);
      }
    } catch {
      // fall through to comma parsing
    }
    if (trimmed.includes(',')) {
      return trimmed
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean);
    }
    return [trimmed];
  }
  if (value === null || value === undefined) return [];
  return [String(value)];
};
const normalizeFieldValue = (value: FieldValue | undefined) => {
  if (Array.isArray(value)) {
    return value.map((entry) => String(entry)).filter(Boolean);
  }
  if (value === null || value === undefined) return [''];
  return [String(value)];
};
const areFieldValuesEqual = (a: FieldValue | undefined, b: FieldValue | undefined) => {
  const aList = normalizeFieldValue(a);
  const bList = normalizeFieldValue(b);
  const isArrayComparison = Array.isArray(a) || Array.isArray(b);
  if (!isArrayComparison) {
    return aList[0] === bList[0];
  }
  const aSorted = Array.from(new Set(aList)).sort();
  const bSorted = Array.from(new Set(bList)).sort();
  if (aSorted.length !== bSorted.length) return false;
  return aSorted.every((entry, index) => entry === bSorted[index]);
};
const isFieldValueEmpty = (value: FieldValue | undefined, descriptor: FieldDescriptor) => {
  if (descriptor.isRelational) {
    return parseRelationalValue(value).length === 0;
  }
  return !String(value ?? '').trim();
};
const isPropertyModelZuid = (value?: string | null) => {
  if (!value) return false;
  return Object.values(PROPERTY_MODEL_ZUIDS).includes(
    value as (typeof PROPERTY_MODEL_ZUIDS)[keyof typeof PROPERTY_MODEL_ZUIDS]
  );
};
const getScopeForModelZuid = (modelZuid?: string | null) => {
  if (!modelZuid) return null;
  const entry = Object.entries(PROPERTY_MODEL_ZUIDS).find(([, value]) => value === modelZuid);
  return (entry?.[0] as 'territory' | 'division' | 'location' | undefined) ?? null;
};
const getScopeValues = (item: ContentItem, scope: 'territory' | 'division' | 'location') => {
  const data = item.data as unknown as Record<string, unknown> | undefined;
  const plural = `${scope}s`;
  const candidates = [
    scope,
    plural,
    `${scope}_zuid`,
    `${scope}_zuids`,
    `${scope}ZUID`,
    `${scope}ZUIDs`,
    `${scope}Id`,
    `${scope}Ids`
  ];
  const values = new Set<string>();
  candidates.forEach((key) => {
    parseRelationalValue(data?.[key]).forEach((entry) => {
      if (entry) values.add(entry);
    });
  });
  return Array.from(values);
};
const isItemInAllowedSet = (item: ContentItem, allowedSet: Set<string>) => {
  if (allowedSet.size === 0) return false;
  if (allowedSet.has(item.meta.ZUID) || allowedSet.has(item.meta.masterZUID)) {
    return true;
  }
  const siblings = item.siblings ? Object.values(item.siblings) : [];
  return siblings.some((zuid) => allowedSet.has(zuid));
};

const BlockFieldRow = memo(function BlockFieldRow({
  descriptor,
  value,
  initialValue,
  onChange,
  onOpenMedia,
  instanceZuid,
  mediaPreviewMap,
  disabled = false,
  errorMessage,
  selectedProperty
}: FieldRowProps) {
  const {
    keyText,
    labelText,
    typeLabel,
    isLongText,
    isImage,
    dateInputType,
    inputType,
    isRequired
  } = descriptor;
  const relationalValues = useMemo(() => {
    if (Array.isArray(value)) return value;
    if (value) return [value];
    return [];
  }, [value]);
  const relationalInitialValues = useMemo(() => {
    if (Array.isArray(initialValue)) return initialValue;
    if (initialValue) return [initialValue];
    return [];
  }, [initialValue]);
  const hasChanges = useMemo(() => {
    if (descriptor.isRelational) {
      const normalized = Array.from(new Set(relationalValues)).sort();
      const initial = Array.from(new Set(relationalInitialValues)).sort();
      if (normalized.length !== initial.length) return true;
      return normalized.some((entry, index) => entry !== initial[index]);
    }
    return String(value ?? '') !== String(initialValue ?? '');
  }, [descriptor.isRelational, initialValue, relationalInitialValues, relationalValues, value]);
  const hasError = Boolean(errorMessage);
  const errorId = hasError ? `${descriptor.id}-error` : undefined;
  const imageValue = isImage ? String(value ?? '').trim() : '';
  const imagePreviewSrc = useMemo(() => {
    if (!isImage || !imageValue) return '';
    if (imageValue.startsWith('http://') || imageValue.startsWith('https://')) return imageValue;
    if (imageValue.startsWith('//')) return `https:${imageValue}`;
    if (imageValue.startsWith('/')) return imageValue;
    return mediaPreviewMap?.get(imageValue) ?? '';
  }, [imageValue, isImage, mediaPreviewMap]);
  const relationModelZuid = instanceZuid
    ? (descriptor.relationalModelZuid ?? undefined)
    : undefined;
  const [relationDialogOpen, setRelationDialogOpen] = useState(false);
  const shouldLoadRelationItems = Boolean(
    relationModelZuid && (relationDialogOpen || relationalValues.length > 0)
  );
  const relationItemsQuery = useGetItems(
    instanceZuid,
    shouldLoadRelationItems ? relationModelZuid : undefined,
    undefined,
    1000,
    { fetchAll: true }
  );
  const shouldLoadInternalLinkItems = Boolean(
    instanceZuid && descriptor.isInternalLink && (relationDialogOpen || relationalValues.length > 0)
  );
  const internalLinkItemsQuery = useQuery({
    enabled: shouldLoadInternalLinkItems,
    queryKey: ['block-internal-link-items', instanceZuid],
    queryFn: () => {
      if (!instanceZuid) return buildEmptyItemsResponse();
      return fetchInternalLinkItems(instanceZuid);
    },
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false
  });
  const relationItemsState = descriptor.isInternalLink
    ? internalLinkItemsQuery
    : relationItemsQuery;
  const relationItems = useMemo(
    () => relationItemsState.data?.data ?? [],
    [relationItemsState.data]
  );
  const shouldLoadRelationModelFields = Boolean(
    relationDialogOpen && descriptor.isRelational && descriptor.relationalModelZuid
  );
  const relationModelFieldsQuery = useGetModelFields(
    instanceZuid,
    shouldLoadRelationModelFields ? (descriptor.relationalModelZuid ?? undefined) : undefined
  );
  const relationModelFields = useMemo(
    () => relationModelFieldsQuery.data?.data ?? [],
    [relationModelFieldsQuery.data]
  );
  const propertyRelationKeys = useMemo(() => {
    const keys: Record<'territory' | 'division' | 'location', string[]> = {
      territory: [],
      division: [],
      location: []
    };
    relationModelFields.forEach((field) => {
      const scope = getScopeForModelZuid(getRelationalModelZuid(field));
      if (!scope) return;
      const key = getFieldKey(field);
      if (key) keys[scope].push(key);
    });
    return keys;
  }, [relationModelFields]);
  const availablePropertyScopes = useMemo(
    () =>
      (['territory', 'division', 'location'] as const).filter(
        (scope) => propertyRelationKeys[scope].length > 0
      ),
    [propertyRelationKeys]
  );
  const supportsPropertyFiltering = useMemo(
    () => availablePropertyScopes.length > 0,
    [availablePropertyScopes.length]
  );
  const showScopeFilter =
    descriptor.isRelational &&
    descriptor.isOneToRelation &&
    !isPropertyModelZuid(descriptor.relationalModelZuid) &&
    supportsPropertyFiltering;
  const [relationScopeFilter, setRelationScopeFilter] = useState<
    'territory' | 'division' | 'location'
  >(selectedProperty?.scope ?? 'location');
  const [internalLinkModelFilter, setInternalLinkModelFilter] = useState(INTERNAL_LINK_MODEL_ALL);
  const [propertySelectOpen, setPropertySelectOpen] = useState(false);
  const [propertySearch, setPropertySearch] = useState('');
  const [propertySelection, setPropertySelection] = useState('');
  const [propertySelectionLabel, setPropertySelectionLabel] = useState('');
  const shouldLoadPropertyItems = Boolean(relationDialogOpen && supportsPropertyFiltering);
  const shouldLoadInternalLinkModels = Boolean(
    instanceZuid && descriptor.isInternalLink && relationDialogOpen
  );
  const internalLinkModelsQuery = useGetModels(
    shouldLoadInternalLinkModels ? instanceZuid : undefined
  );
  const propertyTerritoryQuery = useGetItems(
    instanceZuid,
    shouldLoadPropertyItems ? PROPERTY_MODEL_ZUIDS.territory : undefined,
    undefined,
    1000,
    { fetchAll: true }
  );
  const propertyDivisionQuery = useGetItems(
    instanceZuid,
    shouldLoadPropertyItems ? PROPERTY_MODEL_ZUIDS.division : undefined,
    undefined,
    1000,
    { fetchAll: true }
  );
  const propertyLocationQuery = useGetItems(
    instanceZuid,
    shouldLoadPropertyItems ? PROPERTY_MODEL_ZUIDS.location : undefined,
    undefined,
    1000,
    { fetchAll: true }
  );
  const propertyItemsByScope = useMemo(
    () => ({
      territory: propertyTerritoryQuery.data?.data ?? [],
      division: propertyDivisionQuery.data?.data ?? [],
      location: propertyLocationQuery.data?.data ?? []
    }),
    [propertyDivisionQuery.data, propertyLocationQuery.data, propertyTerritoryQuery.data]
  );
  const propertyItems = propertyItemsByScope[relationScopeFilter];
  const propertyQueryByScope = useMemo(
    () => ({
      territory: propertyTerritoryQuery,
      division: propertyDivisionQuery,
      location: propertyLocationQuery
    }),
    [propertyDivisionQuery, propertyLocationQuery, propertyTerritoryQuery]
  );
  const activePropertyQuery = propertyQueryByScope[relationScopeFilter];
  const propertyLabelMaps = useMemo(() => {
    const buildMap = (items: ContentItem[]) => {
      const map = new Map<string, string>();
      items.forEach((item) => {
        const id = item.meta?.ZUID;
        if (id) map.set(id, resolveItemLabel(item));
      });
      return map;
    };
    return {
      territory: buildMap(propertyItemsByScope.territory),
      division: buildMap(propertyItemsByScope.division),
      location: buildMap(propertyItemsByScope.location)
    };
  }, [propertyItemsByScope]);
  const filteredPropertyItems = useMemo(() => {
    const needle = propertySearch.trim().toLowerCase();
    if (!needle) return propertyItems;
    return propertyItems.filter((item) => buildItemSearchText(item).includes(needle));
  }, [propertyItems, propertySearch]);
  const selectedPropertyLabel = useMemo(() => {
    if (propertySelectionLabel) return propertySelectionLabel;
    if (!propertySelection) return '';
    const match = propertyItems.find((item) => item.meta?.ZUID === propertySelection);
    return match ? resolveItemLabel(match) : '';
  }, [propertyItems, propertySelection, propertySelectionLabel]);
  useEffect(() => {
    if (!relationDialogOpen) return;
    if (!supportsPropertyFiltering) return;
    if (!propertySelection) return;
    if (!activePropertyQuery.isFetched) return;
    if (activePropertyQuery.isLoading || activePropertyQuery.isFetching) return;
    const exists = propertyItems.some((item) => item.meta?.ZUID === propertySelection);
    if (!exists) {
      setPropertySelection('');
      setPropertySelectionLabel('');
    }
  }, [
    activePropertyQuery.isFetched,
    activePropertyQuery.isFetching,
    activePropertyQuery.isLoading,
    propertyItems,
    propertySelection,
    relationDialogOpen,
    supportsPropertyFiltering
  ]);
  useEffect(() => {
    if (!propertySelection || propertySelectionLabel) return;
    if (!propertyItems.length) return;
    const match = propertyItems.find((item) => item.meta?.ZUID === propertySelection);
    if (match) {
      setPropertySelectionLabel(resolveItemLabel(match));
    }
  }, [propertyItems, propertySelection, propertySelectionLabel]);
  useEffect(() => {
    if (!relationDialogOpen) return;
    setPropertySearch('');
    setPropertySelectionLabel('');
    if (selectedProperty?.itemZuid && selectedProperty.scope === relationScopeFilter) {
      setPropertySelection(selectedProperty.itemZuid);
    } else {
      setPropertySelection('');
    }
  }, [
    relationDialogOpen,
    relationScopeFilter,
    selectedProperty?.itemZuid,
    selectedProperty?.scope
  ]);
  useEffect(() => {
    if (!relationDialogOpen) return;
    if (availablePropertyScopes.length === 0) return;
    setRelationScopeFilter((prev) => {
      if (availablePropertyScopes.includes(prev)) return prev;
      if (selectedProperty?.scope && availablePropertyScopes.includes(selectedProperty.scope)) {
        return selectedProperty.scope;
      }
      return availablePropertyScopes[0];
    });
  }, [availablePropertyScopes, relationDialogOpen, selectedProperty?.scope]);
  const scopeFilteredItems = useMemo(() => {
    if (!showScopeFilter) return relationItems;
    if (!propertySelection) return relationItems;
    return relationItems.filter((item) => {
      const keys = propertyRelationKeys[relationScopeFilter] ?? [];
      if (keys.length === 0) {
        const values = getScopeValues(item, relationScopeFilter);
        return values.includes(propertySelection);
      }
      const data = item.data as unknown as Record<string, unknown> | undefined;
      const values = new Set<string>();
      keys.forEach((key) => {
        parseRelationalValue(data?.[key]).forEach((entry) => {
          if (entry) values.add(entry);
        });
      });
      return values.has(propertySelection);
    });
  }, [
    relationItems,
    relationScopeFilter,
    propertyRelationKeys,
    propertySelection,
    showScopeFilter
  ]);
  const internalLinkModelOptions = useMemo(() => {
    if (!descriptor.isInternalLink) return [];
    const modelMap = new Map(
      (internalLinkModelsQuery.data?.data ?? []).map((model) => [model.ZUID, model])
    );
    const modelZuids = Array.from(
      new Set(relationItems.map((item) => item.meta?.contentModelZUID ?? '').filter(Boolean))
    );
    return modelZuids
      .map((zuid) => ({
        zuid,
        label: modelMap.get(zuid)?.label ?? modelMap.get(zuid)?.name ?? zuid
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [descriptor.isInternalLink, internalLinkModelsQuery.data?.data, relationItems]);
  useEffect(() => {
    if (!descriptor.isInternalLink) return;
    if (internalLinkModelFilter === INTERNAL_LINK_MODEL_ALL) return;
    const exists = internalLinkModelOptions.some(
      (option) => option.zuid === internalLinkModelFilter
    );
    if (!exists) {
      setInternalLinkModelFilter(INTERNAL_LINK_MODEL_ALL);
    }
  }, [descriptor.isInternalLink, internalLinkModelFilter, internalLinkModelOptions]);
  const modelFilteredItems = useMemo(() => {
    if (!descriptor.isInternalLink) return scopeFilteredItems;
    if (internalLinkModelFilter === INTERNAL_LINK_MODEL_ALL) return scopeFilteredItems;
    return scopeFilteredItems.filter(
      (item) => (item.meta?.contentModelZUID ?? '') === internalLinkModelFilter
    );
  }, [descriptor.isInternalLink, internalLinkModelFilter, scopeFilteredItems]);
  const getRelationScopeValues = useCallback(
    (item: ContentItem, scope: 'territory' | 'division' | 'location') => {
      const keys = propertyRelationKeys[scope] ?? [];
      if (keys.length === 0) return getScopeValues(item, scope);
      const data = item.data as unknown as Record<string, unknown> | undefined;
      const values = new Set<string>();
      keys.forEach((key) => {
        parseRelationalValue(data?.[key]).forEach((entry) => {
          if (entry) values.add(entry);
        });
      });
      return Array.from(values);
    },
    [propertyRelationKeys]
  );
  const formatPropertyLabels = useCallback((values: string[], map: Map<string, string>) => {
    const uniqueIds = Array.from(new Set(values)).filter(Boolean);
    if (uniqueIds.length === 0) return '';
    const labels = uniqueIds.map((id) => map.get(id)).filter(Boolean);
    if (labels.length === 0) return '';
    const max = 2;
    if (labels.length > max) {
      return `${labels.slice(0, max).join(', ')} +${labels.length - max}`;
    }
    return labels.join(', ');
  }, []);
  const getRelationPropertyLabels = useCallback(
    (item: ContentItem) => {
      const territoryLabel = formatPropertyLabels(
        getRelationScopeValues(item, 'territory'),
        propertyLabelMaps.territory
      );
      const divisionLabel = formatPropertyLabels(
        getRelationScopeValues(item, 'division'),
        propertyLabelMaps.division
      );
      const locationLabel = formatPropertyLabels(
        getRelationScopeValues(item, 'location'),
        propertyLabelMaps.location
      );
      return { territoryLabel, divisionLabel, locationLabel };
    },
    [formatPropertyLabels, getRelationScopeValues, propertyLabelMaps]
  );
  const relationScopeFilterLabel = useMemo(
    () => `${relationScopeFilter[0].toUpperCase()}${relationScopeFilter.slice(1)}`,
    [relationScopeFilter]
  );
  const selectedRelationItems = useMemo(() => {
    if (!relationItems.length) return [];
    if (descriptor.isMultiRelation) {
      return relationItems.filter((item) => relationalValues.includes(item.meta?.ZUID ?? ''));
    }
    const selectedId = relationalValues[0];
    return selectedId ? relationItems.filter((item) => (item.meta?.ZUID ?? '') === selectedId) : [];
  }, [descriptor.isMultiRelation, relationItems, relationalValues]);
  const singleRelationId = descriptor.isMultiRelation ? '' : (relationalValues[0] ?? '');
  const shouldFetchSingleRelationItem = Boolean(
    !descriptor.isMultiRelation &&
    singleRelationId &&
    instanceZuid &&
    relationModelZuid &&
    selectedRelationItems.length === 0
  );
  const singleRelationItemQuery = useQuery({
    enabled: shouldFetchSingleRelationItem,
    queryKey: ['relation-item', instanceZuid, relationModelZuid, singleRelationId],
    queryFn: async () => {
      if (!instanceZuid || !relationModelZuid || !singleRelationId) return null;
      const response = await agent.item.getItem(instanceZuid, relationModelZuid, singleRelationId);
      return response.data ?? null;
    },
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false
  });
  const displaySelectedRelationItems = useMemo(() => {
    if (descriptor.isMultiRelation) return selectedRelationItems;
    if (selectedRelationItems.length > 0) return selectedRelationItems;
    return singleRelationItemQuery.data ? [singleRelationItemQuery.data] : [];
  }, [descriptor.isMultiRelation, selectedRelationItems, singleRelationItemQuery.data]);
  const [showAllSelected, setShowAllSelected] = useState(false);
  const selectedPreviewLimit = 10;
  const relationSelectionLimit = 10;
  const selectedRelationPreviewItems = useMemo(() => {
    if (!descriptor.isMultiRelation) return displaySelectedRelationItems;
    if (showAllSelected) return displaySelectedRelationItems;
    return displaySelectedRelationItems.slice(0, selectedPreviewLimit);
  }, [descriptor.isMultiRelation, displaySelectedRelationItems, showAllSelected]);
  const hasMoreSelected =
    descriptor.isMultiRelation && displaySelectedRelationItems.length > selectedPreviewLimit;
  const selectedRelationIds = useMemo(
    () =>
      new Set(displaySelectedRelationItems.map((item) => item.meta?.ZUID ?? '').filter(Boolean)),
    [displaySelectedRelationItems]
  );
  const [relationPage, setRelationPage] = useState(1);
  const [relationSearch, setRelationSearch] = useState('');
  const filteredRelationItems = useMemo(() => {
    if (!relationSearch.trim()) return modelFilteredItems;
    const needle = relationSearch.trim().toLowerCase();
    return modelFilteredItems.filter((item) => {
      if (buildItemSearchText(item, { includePath: descriptor.isInternalLink }).includes(needle)) {
        return true;
      }
      const { territoryLabel, divisionLabel, locationLabel } = getRelationPropertyLabels(item);
      const propertyLabels = [territoryLabel, divisionLabel, locationLabel]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return propertyLabels.includes(needle);
    });
  }, [descriptor.isInternalLink, getRelationPropertyLabels, relationSearch, modelFilteredItems]);
  const paginatedRelationItems = useMemo(
    () => filteredRelationItems.slice(0, relationPage * RELATION_PAGE_SIZE),
    [filteredRelationItems, relationPage]
  );
  const listRelationItems = useMemo(
    () =>
      displaySelectedRelationItems.length > 0
        ? paginatedRelationItems.filter((item) => !selectedRelationIds.has(item.meta?.ZUID ?? ''))
        : paginatedRelationItems,
    [displaySelectedRelationItems.length, paginatedRelationItems, selectedRelationIds]
  );
  const shownRelationCount = listRelationItems.length + displaySelectedRelationItems.length;
  const hasMoreRelationItems = paginatedRelationItems.length < filteredRelationItems.length;
  useEffect(() => {
    if (!relationDialogOpen) {
      setRelationPage(1);
      return;
    }
    setRelationPage(1);
  }, [
    propertySelection,
    relationDialogOpen,
    relationScopeFilter,
    relationSearch,
    internalLinkModelFilter
  ]);
  const filteredRelationIds = useMemo(
    () =>
      filteredRelationItems.map((item) => item.meta?.ZUID ?? '').filter((value) => Boolean(value)),
    [filteredRelationItems]
  );
  const selectedCount = descriptor.isMultiRelation
    ? relationalValues.length
    : relationalValues[0]
      ? 1
      : 0;

  return (
    <div
      className={cn(
        'space-y-2 rounded-lg border bg-background/80 px-3 py-2 transition-colors',
        hasError
          ? 'border-red-300 bg-red-50/70'
          : hasChanges
            ? 'border-primary/60 bg-primary/5'
            : 'border-border/70'
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">
            {labelText}
            {isRequired && (
              <span
                className="ml-1 text-red-600"
                aria-hidden="true"
              >
                *
              </span>
            )}
          </p>
          {descriptor.descriptionText && (
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground break-words">
              {descriptor.descriptionText}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isRequired && (
            <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
              Required
            </span>
          )}
          <span className="rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
            {typeLabel}
          </span>
        </div>
      </div>
      {hasChanges && (
        <div className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
          Unsaved change
        </div>
      )}
      {descriptor.isRelational ? (
        <div className="space-y-2">
          {displaySelectedRelationItems.length > 0 && (
            <div className="space-y-2">
              {descriptor.isMultiRelation && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>{displaySelectedRelationItems.length} selected</span>
                  {hasMoreSelected && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowAllSelected((prev) => !prev)}
                    >
                      {showAllSelected ? 'Show less' : 'Show all'}
                    </Button>
                  )}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {selectedRelationPreviewItems.map((item) => {
                  const itemId = item.meta?.ZUID ?? '';
                  const label = resolveItemLabel(item);
                  const image = resolveOgImageUrl(item, mediaPreviewMap);
                  const imageSrc = image ?? RELATION_PLACEHOLDER_IMAGE;
                  return (
                    <div
                      key={itemId}
                      className="flex items-center gap-2 rounded-md border border-border/70 bg-background/80 px-2 py-1 text-xs transition-colors hover:bg-primary/10 hover:border-primary/40"
                    >
                      <input
                        type="checkbox"
                        checked
                        readOnly
                        className="size-3 rounded border-border/70 text-primary"
                        aria-label="Selected"
                      />
                      <img
                        src={imageSrc}
                        alt={label}
                        className="size-8 shrink-0 rounded-md object-cover aspect-square"
                        loading="lazy"
                      />
                      <span className="max-w-[140px] truncate">{label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setRelationSearch('');
              if (descriptor.isInternalLink) {
                setInternalLinkModelFilter(INTERNAL_LINK_MODEL_ALL);
              }
              setRelationDialogOpen(true);
            }}
            disabled={disabled}
          >
            {descriptor.isMultiRelation
              ? `Select items${relationalValues.length ? ` (${relationalValues.length})` : ''}`
              : descriptor.isInternalLink
                ? 'Select internal link'
                : 'Select item'}
          </Button>
          <Dialog
            open={relationDialogOpen}
            onOpenChange={(nextOpen) => {
              setRelationDialogOpen(nextOpen);
            }}
          >
            <DialogContent className="max-w-3xl sm:max-w-3xl max-h-[85vh] overflow-hidden p-0">
              <div className="flex max-h-[85vh] flex-col">
                <div className="border-b border-border/70 px-5 pb-4 pt-5 pr-10">
                  <DialogHeader className="gap-1">
                    <DialogTitle>
                      {descriptor.isMultiRelation
                        ? 'Select items'
                        : descriptor.isInternalLink
                          ? 'Select internal link'
                          : 'Select item'}
                    </DialogTitle>
                    <DialogDescription>{labelText}</DialogDescription>
                  </DialogHeader>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {selectedCount} selected · {shownRelationCount} shown /{' '}
                      {filteredRelationItems.length}
                    </span>
                  </div>
                  <div className="mt-3 space-y-2">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Input
                        value={relationSearch}
                        onChange={(event) => setRelationSearch(event.target.value)}
                        placeholder={
                          descriptor.isInternalLink ? 'Search internal links...' : 'Filter items...'
                        }
                        disabled={relationItemsState.isLoading}
                      />
                      {relationSearch.trim() && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setRelationSearch('')}
                        >
                          Clear search
                        </Button>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {descriptor.isInternalLink
                        ? 'Search by title or path to narrow internal links.'
                        : 'Search by item name to narrow the list.'}
                    </p>
                    {descriptor.isInternalLink && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span>Filter model</span>
                          <Select
                            value={internalLinkModelFilter}
                            onValueChange={(value) => setInternalLinkModelFilter(value)}
                            disabled={
                              internalLinkModelsQuery.isLoading &&
                              internalLinkModelOptions.length === 0
                            }
                          >
                            <SelectTrigger className="h-8 w-[220px] text-xs">
                              <SelectValue placeholder="All models" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={INTERNAL_LINK_MODEL_ALL}>All models</SelectItem>
                              {internalLinkModelOptions.map((option) => (
                                <SelectItem
                                  key={option.zuid}
                                  value={option.zuid}
                                >
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    )}
                    {showScopeFilter && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span>Filter by</span>
                          <Select
                            value={relationScopeFilter}
                            onValueChange={(value) =>
                              setRelationScopeFilter(
                                (value as 'territory' | 'division' | 'location') ?? 'location'
                              )
                            }
                          >
                            <SelectTrigger className="h-8 w-[180px] text-xs">
                              <SelectValue placeholder="Select scope" />
                            </SelectTrigger>
                            <SelectContent>
                              {availablePropertyScopes.map((scope) => (
                                <SelectItem
                                  key={scope}
                                  value={scope}
                                >
                                  {`${scope[0].toUpperCase()}${scope.slice(1)}`}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Popover
                            open={propertySelectOpen}
                            onOpenChange={(nextOpen) => {
                              setPropertySelectOpen(nextOpen);
                              if (!nextOpen) setPropertySearch('');
                            }}
                          >
                            <PopoverTrigger asChild>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 text-xs"
                              >
                                {selectedPropertyLabel || `Select ${relationScopeFilter}`}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent
                              align="start"
                              className="w-[280px] p-2"
                            >
                              <Command shouldFilter={false}>
                                <CommandInput
                                  placeholder={`Search ${relationScopeFilter}...`}
                                  value={propertySearch}
                                  onValueChange={setPropertySearch}
                                />
                                <CommandList className="max-h-60">
                                  <CommandEmpty>
                                    {activePropertyQuery.isLoading
                                      ? 'Loading...'
                                      : 'No matching items.'}
                                  </CommandEmpty>
                                  {!propertySearch.trim() && (
                                    <CommandItem
                                      value="all"
                                      onSelect={() => {
                                        setPropertySelection('');
                                        setPropertySelectionLabel('');
                                        setPropertySelectOpen(false);
                                      }}
                                    >
                                      All {relationScopeFilter}s
                                    </CommandItem>
                                  )}
                                  {filteredPropertyItems.map((item) => {
                                    const label = resolveItemLabel(item);
                                    return (
                                      <CommandItem
                                        key={item.meta.ZUID}
                                        value={label}
                                        onSelect={() => {
                                          setPropertySelection(item.meta.ZUID);
                                          setPropertySelectionLabel(label);
                                          setPropertySelectOpen(false);
                                        }}
                                      >
                                        {label}
                                      </CommandItem>
                                    );
                                  })}
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                          {propertySelection && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setPropertySelection('');
                                setPropertySelectionLabel('');
                              }}
                            >
                              Clear filter
                            </Button>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                          <span className="uppercase tracking-wide">Active filter</span>
                          {propertySelection ? (
                            <span className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 font-semibold text-foreground">
                              {relationScopeFilterLabel}: {selectedPropertyLabel}
                            </span>
                          ) : (
                            <span className="rounded-full border border-border/60 bg-muted/30 px-2 py-0.5">
                              None
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Choose a scope and property to narrow related items.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex-1 overflow-auto px-5 py-4">
                  <div className="space-y-3">
                    {relationItemsState.isLoading && (
                      <p className="text-xs text-muted-foreground">
                        {descriptor.isInternalLink
                          ? 'Loading internal links...'
                          : 'Loading related items...'}
                      </p>
                    )}
                    {relationItemsState.isError && (
                      <p className="text-xs text-red-600">
                        {descriptor.isInternalLink
                          ? 'Failed to load internal links.'
                          : 'Failed to load related items.'}
                      </p>
                    )}
                    {!relationItemsState.isLoading &&
                      relationItems.length === 0 &&
                      displaySelectedRelationItems.length === 0 && (
                        <p className="text-xs text-muted-foreground">
                          {descriptor.isInternalLink
                            ? 'No internal links available.'
                            : 'No related items available.'}
                        </p>
                      )}
                    {(relationItems.length > 0 || displaySelectedRelationItems.length > 0) && (
                      <div className="rounded-md border border-border/70 bg-background">
                        <div className="divide-y divide-border/70">
                          {displaySelectedRelationItems.length > 0 && (
                            <div
                              className={cn(
                                'border-b border-primary/20 bg-primary/5 shadow-sm backdrop-blur',
                                !descriptor.isMultiRelation && 'sticky top-0 z-10'
                              )}
                            >
                              <div className="flex items-center justify-between gap-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-primary/80">
                                <div className="flex items-center gap-2">
                                  <span>Selected</span>
                                  <span className="rounded-full border border-primary/30 bg-background/70 px-2 py-0.5 text-[10px] font-semibold text-primary/80">
                                    {displaySelectedRelationItems.length}
                                  </span>
                                </div>
                                {descriptor.isMultiRelation ? (
                                  <span className="text-[10px] font-semibold text-primary/70">
                                    Max {relationSelectionLimit}
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-semibold text-primary/70">
                                    Pinned
                                  </span>
                                )}
                              </div>
                              <div className="divide-y divide-border/70">
                                {descriptor.isMultiRelation
                                  ? displaySelectedRelationItems.map((item) => {
                                      const itemId = item.meta?.ZUID ?? '';
                                      const isChecked = relationalValues.includes(itemId);
                                      const image = resolveOgImageUrl(item, mediaPreviewMap);
                                      const imageSrc = image ?? RELATION_PLACEHOLDER_IMAGE;
                                      const description = resolveRelationDescription(
                                        item,
                                        descriptor.isInternalLink
                                      );
                                      const { territoryLabel, divisionLabel, locationLabel } =
                                        getRelationPropertyLabels(item);
                                      const showPropertyMeta = Boolean(
                                        territoryLabel || divisionLabel || locationLabel
                                      );
                                      return (
                                        <label
                                          key={`selected-${itemId}`}
                                          className="flex items-start gap-3 px-4 py-3 text-sm transition-colors hover:bg-primary/10 hover:border-primary/40 cursor-pointer"
                                        >
                                          <input
                                            type="checkbox"
                                            className="mt-0.5 size-4 rounded border-border/70 text-primary focus-visible:ring-2 focus-visible:ring-ring/40"
                                            checked={isChecked}
                                            disabled={
                                              disabled ||
                                              (!isChecked &&
                                                relationalValues.length >= relationSelectionLimit)
                                            }
                                            onChange={() => {
                                              if (
                                                !isChecked &&
                                                relationalValues.length >= relationSelectionLimit
                                              ) {
                                                return;
                                              }
                                              const next = isChecked
                                                ? relationalValues.filter(
                                                    (entry) => entry !== itemId
                                                  )
                                                : [...relationalValues, itemId];
                                              onChange(keyText, next);
                                            }}
                                          />
                                          <img
                                            src={imageSrc}
                                            alt={resolveItemLabel(item)}
                                            className="size-9 shrink-0 rounded-md object-cover aspect-square"
                                            loading="lazy"
                                          />
                                          <div className="min-w-0">
                                            <p className="break-words whitespace-normal leading-snug">
                                              {resolveItemLabel(item)}
                                            </p>
                                            {showPropertyMeta && (
                                              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                                                {territoryLabel && (
                                                  <span>Territory: {territoryLabel}</span>
                                                )}
                                                {divisionLabel && (
                                                  <span>Division: {divisionLabel}</span>
                                                )}
                                                {locationLabel && (
                                                  <span>Location: {locationLabel}</span>
                                                )}
                                              </p>
                                            )}
                                            {description && (
                                              <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                                                {description}
                                              </p>
                                            )}
                                          </div>
                                        </label>
                                      );
                                    })
                                  : displaySelectedRelationItems.map((item) => {
                                      const itemId = item.meta?.ZUID ?? '';
                                      const label = resolveItemLabel(item);
                                      const image = resolveOgImageUrl(item, mediaPreviewMap);
                                      const imageSrc = image ?? RELATION_PLACEHOLDER_IMAGE;
                                      const description = resolveRelationDescription(
                                        item,
                                        descriptor.isInternalLink
                                      );
                                      const { territoryLabel, divisionLabel, locationLabel } =
                                        getRelationPropertyLabels(item);
                                      const showPropertyMeta = Boolean(
                                        territoryLabel || divisionLabel || locationLabel
                                      );
                                      return (
                                        <button
                                          key={`selected-${itemId}`}
                                          type="button"
                                          className={cn(
                                            'flex w-full items-start gap-3 border border-transparent px-4 py-3 text-sm text-left transition-colors hover:border-primary/40 hover:bg-primary/10 cursor-pointer',
                                            relationalValues[0] === itemId &&
                                              'border-primary/45 bg-primary/10'
                                          )}
                                          onClick={() => {
                                            onChange(keyText, itemId);
                                          }}
                                          disabled={disabled}
                                        >
                                          <input
                                            type="checkbox"
                                            checked={relationalValues[0] === itemId}
                                            readOnly
                                            className="mt-1 size-4 rounded border-border/70 text-primary"
                                            aria-label={
                                              relationalValues[0] === itemId
                                                ? 'Selected'
                                                : 'Not selected'
                                            }
                                          />
                                          <div className="flex min-w-0 flex-1 items-start gap-3">
                                            <img
                                              src={imageSrc}
                                              alt={label}
                                              className="size-9 shrink-0 rounded-md object-cover aspect-square"
                                              loading="lazy"
                                            />
                                            <div className="min-w-0">
                                              <p className="break-words whitespace-normal leading-snug">
                                                {label}
                                              </p>
                                              {showPropertyMeta && (
                                                <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                                                  {territoryLabel && (
                                                    <span>Territory: {territoryLabel}</span>
                                                  )}
                                                  {divisionLabel && (
                                                    <span>Division: {divisionLabel}</span>
                                                  )}
                                                  {locationLabel && (
                                                    <span>Location: {locationLabel}</span>
                                                  )}
                                                </p>
                                              )}
                                              {description && (
                                                <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                                                  {description}
                                                </p>
                                              )}
                                            </div>
                                          </div>
                                        </button>
                                      );
                                    })}
                              </div>
                            </div>
                          )}
                          {relationItems.length > 0 &&
                            (descriptor.isMultiRelation ? (
                              listRelationItems.map((item) => {
                                const itemId = item.meta?.ZUID ?? '';
                                const isChecked = relationalValues.includes(itemId);
                                const image = resolveOgImageUrl(item, mediaPreviewMap);
                                const imageSrc = image ?? RELATION_PLACEHOLDER_IMAGE;
                                const description = resolveRelationDescription(
                                  item,
                                  descriptor.isInternalLink
                                );
                                const { territoryLabel, divisionLabel, locationLabel } =
                                  getRelationPropertyLabels(item);
                                const showPropertyMeta = Boolean(
                                  territoryLabel || divisionLabel || locationLabel
                                );
                                return (
                                  <label
                                    key={itemId}
                                    className="flex items-start gap-3 px-4 py-3 text-sm transition-colors hover:bg-primary/10 hover:border-primary/40 cursor-pointer"
                                  >
                                    <input
                                      type="checkbox"
                                      className="mt-0.5 size-4 rounded border-border/70 text-primary focus-visible:ring-2 focus-visible:ring-ring/40"
                                      checked={isChecked}
                                      disabled={
                                        disabled ||
                                        (!isChecked &&
                                          relationalValues.length >= relationSelectionLimit)
                                      }
                                      onChange={() => {
                                        if (
                                          !isChecked &&
                                          relationalValues.length >= relationSelectionLimit
                                        ) {
                                          return;
                                        }
                                        const next = isChecked
                                          ? relationalValues.filter((entry) => entry !== itemId)
                                          : [...relationalValues, itemId];
                                        onChange(keyText, next);
                                      }}
                                    />
                                    <img
                                      src={imageSrc}
                                      alt={resolveItemLabel(item)}
                                      className="size-9 shrink-0 rounded-md object-cover aspect-square"
                                      loading="lazy"
                                    />
                                    <div className="min-w-0">
                                      <p className="break-words whitespace-normal leading-snug">
                                        {resolveItemLabel(item)}
                                      </p>
                                      {showPropertyMeta && (
                                        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                                          {territoryLabel && (
                                            <span>Territory: {territoryLabel}</span>
                                          )}
                                          {divisionLabel && <span>Division: {divisionLabel}</span>}
                                          {locationLabel && <span>Location: {locationLabel}</span>}
                                        </p>
                                      )}
                                      {description && (
                                        <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                                          {description}
                                        </p>
                                      )}
                                    </div>
                                  </label>
                                );
                              })
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="flex w-full items-start gap-3 rounded-md border border-dashed border-border/70 bg-muted/30 px-4 py-3 text-left text-sm transition-colors hover:border-primary/40 hover:bg-primary/10"
                                  onClick={() => {
                                    onChange(keyText, '');
                                  }}
                                  disabled={disabled}
                                >
                                  <span className="mt-1 inline-flex size-6 items-center justify-center rounded-full border border-border/70 bg-background text-xs font-semibold text-muted-foreground">
                                    -
                                  </span>
                                  <span className="min-w-0">
                                    <span className="block font-medium text-foreground">
                                      No selection
                                    </span>
                                    <span className="mt-1 block text-xs text-muted-foreground">
                                      Clear the current selection for this field.
                                    </span>
                                  </span>
                                </button>
                                {listRelationItems.map((item) => {
                                  const itemId = item.meta?.ZUID ?? '';
                                  const label = resolveItemLabel(item);
                                  const image = resolveOgImageUrl(item, mediaPreviewMap);
                                  const imageSrc = image ?? RELATION_PLACEHOLDER_IMAGE;
                                  const description = resolveRelationDescription(
                                    item,
                                    descriptor.isInternalLink
                                  );
                                  const { territoryLabel, divisionLabel, locationLabel } =
                                    getRelationPropertyLabels(item);
                                  const showPropertyMeta = Boolean(
                                    territoryLabel || divisionLabel || locationLabel
                                  );
                                  return (
                                    <button
                                      key={itemId}
                                      type="button"
                                      className={cn(
                                        'flex w-full items-start gap-3 border border-transparent px-4 py-3 text-sm text-left transition-colors hover:border-primary/40 hover:bg-primary/10 cursor-pointer',
                                        relationalValues[0] === itemId &&
                                          'border-primary/45 bg-primary/10'
                                      )}
                                      onClick={() => {
                                        onChange(keyText, itemId);
                                      }}
                                      disabled={disabled}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={relationalValues[0] === itemId}
                                        readOnly
                                        className="mt-1 size-4 rounded border-border/70 text-primary"
                                        aria-label={
                                          relationalValues[0] === itemId
                                            ? 'Selected'
                                            : 'Not selected'
                                        }
                                      />
                                      <div className="flex min-w-0 flex-1 items-start gap-3">
                                        <img
                                          src={imageSrc}
                                          alt={label}
                                          className="size-9 shrink-0 rounded-md object-cover aspect-square"
                                          loading="lazy"
                                        />
                                        <div className="min-w-0">
                                          <p className="break-words whitespace-normal leading-snug">
                                            {label}
                                          </p>
                                          {showPropertyMeta && (
                                            <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                                              {territoryLabel && (
                                                <span>Territory: {territoryLabel}</span>
                                              )}
                                              {divisionLabel && (
                                                <span>Division: {divisionLabel}</span>
                                              )}
                                              {locationLabel && (
                                                <span>Location: {locationLabel}</span>
                                              )}
                                            </p>
                                          )}
                                          {description && (
                                            <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                                              {description}
                                            </p>
                                          )}
                                        </div>
                                      </div>
                                    </button>
                                  );
                                })}
                              </>
                            ))}
                        </div>
                      </div>
                    )}
                    {relationItems.length > 0 &&
                      filteredRelationItems.length === 0 &&
                      displaySelectedRelationItems.length === 0 && (
                        <p className="text-xs text-muted-foreground">
                          No results match your filter.
                        </p>
                      )}
                    {hasMoreRelationItems && (
                      <div className="flex justify-center pt-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setRelationPage((prev) => prev + 1)}
                          disabled={relationItemsState.isLoading}
                        >
                          Load more ({paginatedRelationItems.length}/{filteredRelationItems.length})
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
                <div className="border-t border-border/70 px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {descriptor.isMultiRelation ? (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onChange(keyText, [])}
                            disabled={disabled || relationalValues.length === 0}
                          >
                            Deselect all
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              onChange(
                                keyText,
                                Array.from(
                                  new Set([...relationalValues, ...filteredRelationIds])
                                ).slice(0, relationSelectionLimit)
                              )
                            }
                            disabled={
                              disabled ||
                              filteredRelationIds.length === 0 ||
                              relationalValues.length >= relationSelectionLimit
                            }
                          >
                            Select all
                          </Button>
                        </>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onChange(keyText, '')}
                          disabled={disabled || !relationalValues[0]}
                        >
                          Clear selection
                        </Button>
                      )}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setRelationDialogOpen(false)}
                    >
                      Done
                    </Button>
                  </div>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      ) : descriptor.isYesNo ? (
        (() => {
          const rawValue = Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
          const hasValue = String(rawValue ?? '').trim() !== '';
          const isYesSelected = isTruthyValue(rawValue);
          const isNoSelected = hasValue && !isYesSelected;
          return (
            <ButtonGroup className="w-fit">
              <Button
                type="button"
                variant={isYesSelected ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => onChange(keyText, '1')}
                disabled={disabled}
                aria-pressed={isYesSelected}
              >
                Yes
              </Button>
              <Button
                type="button"
                variant={isNoSelected ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => onChange(keyText, '0')}
                disabled={disabled}
                aria-pressed={isNoSelected}
              >
                No
              </Button>
            </ButtonGroup>
          );
        })()
      ) : isImage ? (
        <div className="space-y-2">
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenMedia(keyText)}
              disabled={disabled}
            >
              Choose from Media
            </Button>
          </div>
          {imagePreviewSrc && (
            <div className="overflow-hidden rounded-md border border-border/70 bg-muted/20">
              <img
                src={imagePreviewSrc}
                alt={labelText}
                className="h-40 w-full object-cover"
                loading="lazy"
              />
            </div>
          )}
        </div>
      ) : isLongText ? (
        <Textarea
          value={String(value ?? '')}
          onChange={(event) => onChange(keyText, event.target.value)}
          placeholder={`Enter ${labelText}`}
          disabled={disabled}
          required={isRequired}
          aria-invalid={hasError}
          aria-describedby={errorId}
        />
      ) : dateInputType ? (
        <Input
          type={dateInputType}
          value={normalizeDateFieldValue(value, dateInputType)}
          onChange={(event) => onChange(keyText, event.target.value)}
          disabled={disabled}
          required={isRequired}
          aria-invalid={hasError}
          aria-describedby={errorId}
        />
      ) : (
        <Input
          type={inputType}
          value={String(value ?? '')}
          onChange={(event) => onChange(keyText, event.target.value)}
          placeholder={`Enter ${labelText}`}
          disabled={disabled}
          required={isRequired}
          aria-invalid={hasError}
          aria-describedby={errorId}
        />
      )}
      {hasError && (
        <p
          id={errorId}
          className="text-xs text-red-600"
        >
          {errorMessage}
        </p>
      )}
    </div>
  );
});
BlockFieldRow.displayName = 'BlockFieldRow';

export function BlockPopover({ elementId, label = 'Block', children, mode = 'canvas' }: Props) {
  const setCanvasElements = useCanvasElements((state) => state.setCanvasElements);
  const { blocks } = useDraggableBlocks();
  const blocksQuery = useGetBlocks();
  const { currentInstance } = useCurrentInstance();
  const { currentItem } = useCurrentItem();
  const { currentModel } = useCurrentModel();
  const memberAccess = useMemberAccess();
  const { previewKey } = usePreviewKey();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [propertyFieldsOpen, setPropertyFieldsOpen] = useState(false);
  const showSheet = mode === 'canvas' && isMobile;
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const movedRef = useRef(false);
  const ignoreClickRef = useRef(false);
  const startBlockUpdate = useBlockUpdateStatus((state) => state.startUpdating);
  const stopBlockUpdate = useBlockUpdateStatus((state) => state.stopUpdating);
  const blockUpdateCount = useBlockUpdateStatus(
    useCallback((state) => state.updatingCounts[elementId] ?? 0, [elementId])
  );
  const isTemplateItem = currentItem?.kind === 'template';
  const selectedProperty = useMemo(() => {
    if (isTemplateItem) return null;
    if (currentModel?.zuid && currentItem?.zuid) {
      const scope = getScopeForModelZuid(currentModel.zuid);
      if (scope) {
        return {
          scope,
          modelZuid: currentModel.zuid,
          itemZuid: currentItem.zuid
        };
      }
    }
    return parseSelectedProperty();
  }, [currentItem?.zuid, currentModel?.zuid, isTemplateItem]);

  const currentElement = useCanvasElements(
    useCallback((state) => state.canvasElements.find((item) => item.id === elementId), [elementId])
  );
  const isStarterLayoutBlockReadOnly = Boolean(
    !isTemplateItem && currentElement?.obj.blockFieldsReadOnly
  );
  const parsedInfo = useMemo(() => {
    const source =
      currentElement?.obj.templateContent ??
      currentElement?.obj.content ??
      currentElement?.obj.htmlString ??
      '';
    return parseBlockParsley(source);
  }, [
    currentElement?.obj.content,
    currentElement?.obj.htmlString,
    currentElement?.obj.templateContent
  ]);

  const blockName = currentElement?.obj.blockName || parsedInfo.blockName;
  const blockVariantZuid = currentElement?.obj.blockVariantZuid || parsedInfo.variantZuid;
  const blockVariantVersion = currentElement?.obj.blockVariantVersion ?? parsedInfo.variantVersion;
  const availableBlocks = useMemo(
    () => (blocks.length > 0 ? blocks : (blocksQuery.data ?? [])),
    [blocks, blocksQuery.data]
  );
  const blockModel = useMemo(
    () =>
      availableBlocks.find(
        (block) =>
          block.obj.blockName === blockName ||
          (currentElement?.obj.modelZuid && block.obj.modelZuid === currentElement.obj.modelZuid)
      ),
    [availableBlocks, blockName, currentElement?.obj.modelZuid]
  );
  const modelLabel = blockModel?.name ?? blockName ?? '';
  const normalizedPanelLabel = normalizeKeyLoose(String(label ?? ''));
  const normalizedModelLabel = normalizeKeyLoose(modelLabel);
  const showModelMeta =
    Boolean(modelLabel) &&
    (!normalizedPanelLabel ||
      normalizedPanelLabel === normalizeKeyLoose('block') ||
      normalizedPanelLabel !== normalizedModelLabel);
  const modelZuid = currentElement?.obj.modelZuid || blockModel?.obj.modelZuid;
  const variantsQuery = useGetBlockVariants(modelZuid);
  const fieldsQuery = useGetModelFields(currentInstance?.zuid, modelZuid);
  const mediaQuery = useGetMediaElements();
  const shouldLoadDivisionOptions = Boolean(selectedProperty?.scope);
  const shouldLoadLocationOptions =
    selectedProperty?.scope === 'territory' || selectedProperty?.scope === 'division';
  const divisionItemsQuery = useGetItems(
    currentInstance?.zuid,
    shouldLoadDivisionOptions ? PROPERTY_MODEL_ZUIDS.division : undefined,
    undefined,
    1000,
    { fetchAll: true }
  );
  const locationItemsQuery = useGetItems(
    currentInstance?.zuid,
    shouldLoadLocationOptions ? PROPERTY_MODEL_ZUIDS.location : undefined,
    undefined,
    1000,
    { fetchAll: true }
  );
  const shouldLoadSelectedProperty = Boolean(
    selectedProperty?.modelZuid && selectedProperty?.itemZuid
  );
  const selectedPropertyQuery = useGetItems(
    currentInstance?.zuid,
    shouldLoadSelectedProperty ? selectedProperty?.modelZuid : undefined,
    undefined,
    1000,
    { fetchAll: true }
  );
  const selectedPropertyContextLabel = useMemo(() => {
    if (!selectedProperty?.itemZuid) return '';
    if (currentItem?.zuid === selectedProperty.itemZuid) {
      return resolveCurrentItemLabel(currentItem);
    }
    const items = selectedPropertyQuery.data?.data ?? [];
    const match = items.find((item) => item.meta?.ZUID === selectedProperty.itemZuid);
    if (match) return resolveItemLabel(match);
    if (selectedPropertyQuery.isLoading || selectedPropertyQuery.isFetching) return '';
    return getUnavailablePropertyLabel(selectedProperty?.scope);
  }, [
    currentItem,
    selectedProperty?.itemZuid,
    selectedProperty?.scope,
    selectedPropertyQuery.data,
    selectedPropertyQuery.isFetching,
    selectedPropertyQuery.isLoading
  ]);
  const selectedPropertyScopeLabel = useMemo(() => {
    if (!selectedProperty?.scope) return '';
    return `${selectedProperty.scope[0]?.toUpperCase()}${selectedProperty.scope.slice(1)}`;
  }, [selectedProperty?.scope]);
  const { save: saveItemFields } = useUpdateItem();
  const { create: createItem, isPending: isCreatingVariant } = useCreateItem();

  const sortedVariants = useMemo(() => {
    const items = variantsQuery.data ?? [];
    return items.slice().sort((a, b) => {
      const aDate = new Date(a.web?.updatedAt ?? a.meta?.updatedAt ?? 0).getTime();
      const bDate = new Date(b.web?.updatedAt ?? b.meta?.updatedAt ?? 0).getTime();
      return bDate - aDate;
    });
  }, [variantsQuery.data]);
  const variantMap = useMemo(
    () => new Map(sortedVariants.map((variant) => [variant.meta.ZUID, variant])),
    [sortedVariants]
  );
  const activeVariantZuid =
    blockVariantZuid && variantMap.has(blockVariantZuid) ? blockVariantZuid : undefined;
  const selectedVariant = activeVariantZuid ? variantMap.get(activeVariantZuid) : undefined;
  const [selectedVariantVersion, setSelectedVariantVersion] = useState<number | null>(null);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const variantVersionsQuery = useQuery({
    queryKey: ['block-variant-versions', currentInstance?.zuid, modelZuid, activeVariantZuid],
    queryFn: () => agent.item.getItemVersions(currentInstance?.zuid, modelZuid, activeVariantZuid),
    enabled: Boolean(currentInstance?.zuid && modelZuid && activeVariantZuid),
    staleTime: 30_000
  });
  const publishingsQuery = useQuery({
    queryKey: ['block-variant-publishings', currentInstance?.zuid, modelZuid, activeVariantZuid],
    queryFn: () =>
      agent.item.getItemPublishings(currentInstance?.zuid, modelZuid, activeVariantZuid),
    enabled: Boolean(currentInstance?.zuid && modelZuid && activeVariantZuid),
    staleTime: 30_000
  });
  const variantVersions = useMemo(() => {
    const items = variantVersionsQuery.data?.data ?? [];
    return items
      .slice()
      .sort((a, b) => (resolveItemVersion(b) ?? 0) - (resolveItemVersion(a) ?? 0));
  }, [variantVersionsQuery.data?.data]);
  const publishings = useMemo(
    () => normalizePublishingsPayload(publishingsQuery.data),
    [publishingsQuery.data]
  );
  const activePublishing = useMemo(
    () => publishings.find((entry) => isPublishingActive(entry)) ?? null,
    [publishings]
  );
  const publishedVersion = useMemo(
    () => resolvePublishingVersion(activePublishing),
    [activePublishing]
  );
  const isSelectedVariantPublished = useMemo(
    () => selectedVariantVersion !== null && selectedVariantVersion === publishedVersion,
    [publishedVersion, selectedVariantVersion]
  );
  const selectedVariantVersionData = useMemo(() => {
    if (!selectedVariant) return undefined;
    if (selectedVariantVersion === null) return selectedVariant;
    return (
      variantVersions.find(
        (versionItem) => resolveItemVersion(versionItem) === selectedVariantVersion
      ) ?? selectedVariant
    );
  }, [selectedVariant, selectedVariantVersion, variantVersions]);
  const publishVariantMutation = useMutation({
    mutationFn: async () => {
      if (!currentInstance?.zuid || !modelZuid || !activeVariantZuid) {
        throw new Error('Select a variant before publishing.');
      }
      if (selectedVariantVersion === null || !Number.isFinite(selectedVariantVersion)) {
        throw new Error('Select a valid variant version to publish.');
      }
      await agent.item.publishItemVersion(
        currentInstance.zuid,
        modelZuid,
        activeVariantZuid,
        selectedVariantVersion
      );
    },
    onSuccess: async () => {
      await publishingsQuery.refetch();
      await queryClient.invalidateQueries({
        queryKey: ['block-variant-publishings', currentInstance?.zuid, modelZuid, activeVariantZuid]
      });
      setPublishError(null);
      setPublishConfirmOpen(false);
      appToast.success('Variant published');
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : 'Unable to publish variant.';
      setPublishError(message);
      appToast.error('Publish failed', message);
    }
  });
  const isPublishingVariant = publishVariantMutation.isPending;
  const fields = useMemo(() => fieldsQuery.data?.data ?? [], [fieldsQuery.data?.data]);
  useEffect(() => {
    if (typeof blockVariantVersion === 'number' && Number.isFinite(blockVariantVersion)) {
      setSelectedVariantVersion(blockVariantVersion);
      return;
    }
    setSelectedVariantVersion(resolveItemVersion(selectedVariant));
  }, [blockVariantVersion, selectedVariant]);
  useEffect(() => {
    setPublishError(null);
    setPublishConfirmOpen(false);
  }, [activeVariantZuid, selectedVariantVersion]);
  useEffect(() => {
    if (!selectedVariant || variantVersions.length === 0) return;
    setSelectedVariantVersion((prev) => {
      if (
        prev !== null &&
        variantVersions.some((versionItem) => resolveItemVersion(versionItem) === prev)
      ) {
        return prev;
      }
      return resolveItemVersion(variantVersions[0]) ?? resolveItemVersion(selectedVariant);
    });
  }, [selectedVariant, variantVersions]);
  const primaryFieldKey = useMemo(() => getPrimaryFieldKey(fields), [fields]);
  const fieldDescriptors = useMemo(
    () =>
      fields
        .map((field) => {
          const keyText = getFieldKey(field);
          if (!keyText) return null;
          if (isResponseManagedFieldKey(keyText)) return null;
          const relationalModelZuid = getRelationalModelZuid(field);
          const fieldMeta = field as unknown as Record<string, unknown>;
          const rawDescription =
            (typeof fieldMeta.description === 'string' ? fieldMeta.description : null) ??
            (typeof fieldMeta.desc === 'string' ? fieldMeta.desc : null) ??
            (typeof fieldMeta.helpText === 'string' ? fieldMeta.helpText : null) ??
            (typeof fieldMeta.help_text === 'string' ? fieldMeta.help_text : null);
          const labelText = normalizeFieldLabel(field.label, keyText) || 'Untitled field';
          const descriptionText = normalizeFieldLabel(rawDescription);
          const rawType = normalizeFieldType(
            field.type ?? field.dataType ?? field.data_type ?? field.datatype
          );
          const relationshipType = getRelationshipType(field);
          const isInternalLink = isInternalLinkFieldType(rawType);
          const isRelational = Boolean(relationalModelZuid) || isInternalLink;
          const isMultiRelation = isRelational && isMultiRelationField(field);
          const isOneToRelation = isRelational && isOneToRelationType(relationshipType);
          const typeLabel = isInternalLink
            ? 'INTERNAL LINK'
            : isRelational
              ? isMultiRelation
                ? 'RELATION (MULTI)'
                : 'RELATION'
              : rawType
                ? rawType.toUpperCase()
                : 'FIELD';
          const isYesNo = !isRelational && isYesNoFieldType(rawType);
          const isLongText = !isRelational && !isYesNo && LONG_TEXT_TYPES.has(rawType);
          const isImage = !isRelational && IMAGE_TYPES.has(rawType);
          const isExternalLink = !isRelational && !isImage && isExternalLinkFieldType(rawType);
          const dateInputType =
            !isRelational && !isYesNo && !isLongText && !isImage
              ? resolveDateInputType(rawType)
              : null;
          const requiredFlag =
            field.required ??
            field.isRequired ??
            field.settings?.required ??
            field.validation?.required ??
            field.validation?.requiredValue;
          const isRequired = isTruthyValue(requiredFlag);
          const inputType =
            rawType === 'number' || rawType === 'integer' || rawType === 'decimal'
              ? 'number'
              : rawType === 'email'
                ? 'email'
                : rawType === 'url' || isImage
                  ? 'url'
                  : 'text';

          return {
            id: field.ZUID,
            keyText,
            labelText,
            descriptionText,
            rawType,
            typeLabel,
            isLongText,
            isImage,
            isExternalLink,
            isYesNo,
            dateInputType,
            inputType,
            isRequired,
            isRelational,
            isInternalLink,
            relationalModelZuid,
            isMultiRelation,
            relationshipType,
            isOneToRelation
          };
        })
        .filter((descriptor): descriptor is FieldDescriptor => Boolean(descriptor)),
    [fields]
  );
  const variantPropertyRelationKeys = useMemo(() => {
    const keys: Record<'territory' | 'division' | 'location', string[]> = {
      territory: [],
      division: [],
      location: []
    };
    fieldDescriptors.forEach((descriptor) => {
      if (!descriptor.isRelational) return;
      const scope = getScopeForModelZuid(descriptor.relationalModelZuid);
      if (!scope) return;
      if (!descriptor.keyText) return;
      keys[scope].push(descriptor.keyText);
    });
    return keys;
  }, [fieldDescriptors]);
  const fieldDescriptorMap = useMemo(
    () => new Map(fieldDescriptors.map((descriptor) => [descriptor.keyText, descriptor])),
    [fieldDescriptors]
  );
  const [fieldValues, setFieldValues] = useState<Record<string, FieldValue>>({});
  const [initialFieldValues, setInitialFieldValues] = useState<Record<string, FieldValue>>({});
  const [fieldSaveError, setFieldSaveError] = useState<string | null>(null);
  const [fieldValidationErrors, setFieldValidationErrors] = useState<Record<string, string>>({});
  const [hasAttemptedSave, setHasAttemptedSave] = useState(false);
  const [fieldSearch, setFieldSearch] = useState('');
  const [fieldFilter, setFieldFilter] = useState(FIELD_FILTER_ALL);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [activeMediaFieldKey, setActiveMediaFieldKey] = useState<string | null>(null);
  const [pendingMediaContent, setPendingMediaContent] = useState('');
  const mediaUploadInputRef = useRef<HTMLInputElement | null>(null);
  const uploadMediaMutation = useUploadMediaFile();
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isPreviewRefreshing, setIsPreviewRefreshing] = useState(false);
  const committedPreviewRef = useRef<string | undefined>(undefined);
  const lastPreviewHtmlRef = useRef<string | null>(null);
  const previewRefreshRequestRef = useRef(0);
  const [newVariantName, setNewVariantName] = useState('');
  const [createVariantOpen, setCreateVariantOpen] = useState(false);
  const [createVariantError, setCreateVariantError] = useState<string | null>(null);
  const [variantDialogOpen, setVariantDialogOpen] = useState(false);
  const [variantSearch, setVariantSearch] = useState('');
  const [divisionFilterSearch, setDivisionFilterSearch] = useState('');
  const [locationFilterSearch, setLocationFilterSearch] = useState('');
  const [divisionFilterOpen, setDivisionFilterOpen] = useState(false);
  const [locationFilterOpen, setLocationFilterOpen] = useState(false);
  const [variantDivisionFilter, setVariantDivisionFilter] = useState(VARIANT_FILTER_ALL);
  const [variantLocationFilter, setVariantLocationFilter] = useState(VARIANT_FILTER_ALL);
  const [creatorNameMap, setCreatorNameMap] = useState<Record<string, string>>({});
  const creatorRequestRef = useRef<Set<string>>(new Set());
  const lockedRelationalFieldKeys = useMemo(() => {
    if (!selectedProperty?.modelZuid || !selectedProperty.itemZuid) return new Set<string>();
    const keys = new Set<string>();
    fieldDescriptors.forEach((descriptor) => {
      if (!descriptor.isRelational) return;
      if (descriptor.relationalModelZuid !== selectedProperty.modelZuid) return;
      const existing = parseRelationalValue(fieldValues[descriptor.keyText]);
      if (existing.length === 0 || existing.every((id) => id === selectedProperty.itemZuid)) {
        keys.add(descriptor.keyText);
      }
    });
    return keys;
  }, [fieldDescriptors, fieldValues, selectedProperty?.itemZuid, selectedProperty?.modelZuid]);
  const fieldTypeFilters = useMemo(
    () =>
      Array.from(
        new Set(
          fieldDescriptors
            .filter((descriptor) => !descriptor.isRelational)
            .map((descriptor) => descriptor.rawType)
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b)),
    [fieldDescriptors]
  );
  const validFieldFilters = useMemo(() => {
    const values = new Set<string>([
      FIELD_FILTER_ALL,
      FIELD_FILTER_REQUIRED,
      FIELD_FILTER_MISSING,
      FIELD_FILTER_CHANGED,
      FIELD_FILTER_RELATIONAL,
      FIELD_FILTER_INTERNAL_LINK,
      FIELD_FILTER_EXTERNAL_LINK,
      FIELD_FILTER_MEDIA
    ]);
    fieldTypeFilters.forEach((type) => values.add(type));
    return values;
  }, [fieldTypeFilters]);
  useEffect(() => {
    if (!validFieldFilters.has(fieldFilter)) {
      setFieldFilter(FIELD_FILTER_ALL);
    }
  }, [fieldFilter, validFieldFilters]);
  const filteredFieldDescriptors = useMemo(() => {
    const needle = normalizeKeyLoose(fieldSearch);
    const filteredType = fieldTypeFilters.includes(fieldFilter) ? fieldFilter : '';
    return fieldDescriptors.filter((descriptor) => {
      if (needle) {
        const haystack = normalizeKeyLoose(`${descriptor.labelText} ${descriptor.keyText}`);
        if (!haystack.includes(needle)) return false;
      }
      if (fieldFilter === FIELD_FILTER_REQUIRED) return descriptor.isRequired;
      if (fieldFilter === FIELD_FILTER_MISSING) {
        if (!descriptor.isRequired) return false;
        return isFieldValueEmpty(fieldValues[descriptor.keyText], descriptor);
      }
      if (fieldFilter === FIELD_FILTER_CHANGED) {
        return !areFieldValuesEqual(
          fieldValues[descriptor.keyText],
          initialFieldValues[descriptor.keyText]
        );
      }
      if (fieldFilter === FIELD_FILTER_RELATIONAL) return descriptor.isRelational;
      if (fieldFilter === FIELD_FILTER_INTERNAL_LINK) return descriptor.isInternalLink;
      if (fieldFilter === FIELD_FILTER_EXTERNAL_LINK) return descriptor.isExternalLink;
      if (fieldFilter === FIELD_FILTER_MEDIA) return descriptor.isImage;
      if (filteredType) return descriptor.rawType === filteredType;
      return true;
    });
  }, [
    fieldDescriptors,
    fieldFilter,
    fieldSearch,
    fieldTypeFilters,
    fieldValues,
    initialFieldValues
  ]);
  const propertyFieldDescriptors = useMemo(
    () =>
      filteredFieldDescriptors.filter(
        (descriptor) =>
          descriptor.isRelational && isPropertyModelZuid(descriptor.relationalModelZuid)
      ),
    [filteredFieldDescriptors]
  );
  const nonPropertyFieldDescriptors = useMemo(
    () =>
      filteredFieldDescriptors.filter(
        (descriptor) =>
          !descriptor.isRelational || !isPropertyModelZuid(descriptor.relationalModelZuid)
      ),
    [filteredFieldDescriptors]
  );
  const isTerritoryScope = selectedProperty?.scope === 'territory';
  const isDivisionScope = selectedProperty?.scope === 'division';
  const memberFilterEnabled = true;
  const divisionItems = useMemo(
    () => divisionItemsQuery.data?.data ?? [],
    [divisionItemsQuery.data]
  );
  const locationItems = useMemo(
    () => locationItemsQuery.data?.data ?? [],
    [locationItemsQuery.data]
  );
  const divisionIdsForSelectedTerritory = useMemo(() => {
    if (!isTerritoryScope || !selectedProperty?.itemZuid) return new Set<string>();
    const ids = new Set<string>();
    divisionItems.forEach((item) => {
      if (memberFilterEnabled && !memberAccess.allowedDivisions.has(item.meta.ZUID)) {
        return;
      }
      const territories = getScopeValues(item, 'territory');
      if (territories.includes(selectedProperty.itemZuid)) {
        ids.add(item.meta.ZUID);
      }
    });
    return ids;
  }, [
    divisionItems,
    isTerritoryScope,
    memberAccess.allowedDivisions,
    memberFilterEnabled,
    selectedProperty?.itemZuid
  ]);
  const locationIdsForSelectedTerritory = useMemo(() => {
    if (!isTerritoryScope || !selectedProperty?.itemZuid) return new Set<string>();
    const ids = new Set<string>();
    locationItems.forEach((item) => {
      if (memberFilterEnabled && !memberAccess.allowedLocations.has(item.meta.ZUID)) {
        return;
      }
      const territories = getScopeValues(item, 'territory');
      if (territories.includes(selectedProperty.itemZuid)) {
        ids.add(item.meta.ZUID);
        return;
      }
      const divisions = getScopeValues(item, 'division');
      if (divisions.some((id) => divisionIdsForSelectedTerritory.has(id))) {
        ids.add(item.meta.ZUID);
      }
    });
    return ids;
  }, [
    divisionIdsForSelectedTerritory,
    isTerritoryScope,
    memberAccess.allowedLocations,
    memberFilterEnabled,
    locationItems,
    selectedProperty?.itemZuid
  ]);
  const locationIdsForSelectedDivision = useMemo(() => {
    if (!isDivisionScope || !selectedProperty?.itemZuid) return new Set<string>();
    const ids = new Set<string>();
    locationItems.forEach((item) => {
      if (memberFilterEnabled && !memberAccess.allowedLocations.has(item.meta.ZUID)) {
        return;
      }
      const divisions = getScopeValues(item, 'division');
      if (divisions.includes(selectedProperty.itemZuid)) {
        ids.add(item.meta.ZUID);
      }
    });
    return ids;
  }, [
    isDivisionScope,
    memberAccess.allowedLocations,
    memberFilterEnabled,
    locationItems,
    selectedProperty?.itemZuid
  ]);
  const scopedDivisionItems = useMemo(() => {
    if (!isTerritoryScope) return [];
    let next = divisionItems;
    if (selectedProperty?.itemZuid) {
      next = next.filter((item) =>
        getScopeValues(item, 'territory').includes(selectedProperty.itemZuid)
      );
    }
    if (memberFilterEnabled) {
      next = next.filter((item) => isItemInAllowedSet(item, memberAccess.allowedDivisions));
    }
    return next;
  }, [
    divisionItems,
    isTerritoryScope,
    memberAccess.allowedDivisions,
    memberFilterEnabled,
    selectedProperty?.itemZuid
  ]);
  const scopedLocationItems = useMemo(() => {
    if (!isTerritoryScope && !isDivisionScope) return [];
    let next = locationItems;
    if (isTerritoryScope && selectedProperty?.itemZuid) {
      next = next.filter((item) =>
        getScopeValues(item, 'territory').includes(selectedProperty.itemZuid)
      );
    }
    if (isDivisionScope && selectedProperty?.itemZuid) {
      next = next.filter((item) =>
        getScopeValues(item, 'division').includes(selectedProperty.itemZuid)
      );
    }
    if (isTerritoryScope) {
      if (variantDivisionFilter !== VARIANT_FILTER_ALL) {
        next = next.filter((item) =>
          getScopeValues(item, 'division').includes(variantDivisionFilter)
        );
      }
    }
    if (memberFilterEnabled) {
      next = next.filter((item) => isItemInAllowedSet(item, memberAccess.allowedLocations));
    }
    return next;
  }, [
    isDivisionScope,
    isTerritoryScope,
    locationItems,
    memberAccess.allowedLocations,
    memberFilterEnabled,
    selectedProperty?.itemZuid,
    variantDivisionFilter
  ]);
  const divisionOptions = useMemo(() => {
    const options = scopedDivisionItems
      .map((item) => ({
        id: item.meta.ZUID,
        label: resolveItemLabel(item)
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
    return options;
  }, [scopedDivisionItems]);
  const locationOptions = useMemo(() => {
    const options = scopedLocationItems
      .map((item) => ({
        id: item.meta.ZUID,
        label: resolveItemLabel(item)
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
    return options;
  }, [scopedLocationItems]);
  const divisionLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    divisionItems.forEach((item) => {
      const label = resolveItemLabel(item);
      const id = item.meta?.ZUID;
      if (id) map.set(id, label);
      if (item.meta?.masterZUID) map.set(item.meta.masterZUID, label);
      const siblings = item.siblings ? Object.values(item.siblings) : [];
      siblings.forEach((siblingId) => {
        if (siblingId) map.set(siblingId, label);
      });
    });
    return map;
  }, [divisionItems]);
  const locationLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    locationItems.forEach((item) => {
      const label = resolveItemLabel(item);
      const id = item.meta?.ZUID;
      if (id) map.set(id, label);
      if (item.meta?.masterZUID) map.set(item.meta.masterZUID, label);
      const siblings = item.siblings ? Object.values(item.siblings) : [];
      siblings.forEach((siblingId) => {
        if (siblingId) map.set(siblingId, label);
      });
    });
    return map;
  }, [locationItems]);
  const emptyLabelMap = useMemo(() => new Map<string, string>(), []);
  const resolveScopeLabel = useCallback(
    (id: string, map: Map<string, string>) => {
      if (!id) return '';
      const mapped = map.get(id);
      if (mapped) return mapped;
      if (id === selectedProperty?.itemZuid && selectedPropertyContextLabel) {
        return selectedPropertyContextLabel;
      }
      return '';
    },
    [selectedProperty?.itemZuid, selectedPropertyContextLabel]
  );
  const formatScopeLabels = useCallback(
    (ids: string[], map: Map<string, string>) => {
      const uniqueIds = Array.from(new Set(ids)).filter(Boolean);
      if (uniqueIds.length === 0) return '';
      const labels = uniqueIds.map((id) => resolveScopeLabel(id, map)).filter(Boolean);
      if (labels.length === 0) return '';
      const max = 2;
      if (labels.length > max) {
        return `${labels.slice(0, max).join(', ')} +${labels.length - max}`;
      }
      return labels.join(', ');
    },
    [resolveScopeLabel]
  );
  const filteredDivisionOptions = useMemo(() => {
    if (!divisionFilterSearch.trim()) return divisionOptions;
    const needle = divisionFilterSearch.trim().toLowerCase();
    return divisionOptions.filter((option) => option.label.toLowerCase().includes(needle));
  }, [divisionFilterSearch, divisionOptions]);
  const filteredLocationOptions = useMemo(() => {
    if (!locationFilterSearch.trim()) return locationOptions;
    const needle = locationFilterSearch.trim().toLowerCase();
    return locationOptions.filter((option) => option.label.toLowerCase().includes(needle));
  }, [locationFilterSearch, locationOptions]);
  const selectedDivisionLabel = useMemo(() => {
    if (variantDivisionFilter === VARIANT_FILTER_ALL) return 'All divisions';
    return (
      divisionOptions.find((option) => option.id === variantDivisionFilter)?.label ??
      'All divisions'
    );
  }, [divisionOptions, variantDivisionFilter]);
  const selectedLocationLabel = useMemo(() => {
    if (variantLocationFilter === VARIANT_FILTER_ALL) return 'All locations';
    return (
      locationOptions.find((option) => option.id === variantLocationFilter)?.label ??
      'All locations'
    );
  }, [locationOptions, variantLocationFilter]);
  const hasVariantFilters =
    variantDivisionFilter !== VARIANT_FILTER_ALL || variantLocationFilter !== VARIANT_FILTER_ALL;
  const selectedPropertyKey = useMemo(() => {
    if (!selectedProperty?.scope || !selectedProperty?.itemZuid) return '';
    return `${selectedProperty.scope}:${selectedProperty.itemZuid}`;
  }, [selectedProperty?.itemZuid, selectedProperty?.scope]);
  const isLocationFilterEnabled = isDivisionScope || isTerritoryScope;
  const isVariantFilterPending =
    variantsQuery.isLoading ||
    variantsQuery.isFetching ||
    divisionItemsQuery.isLoading ||
    divisionItemsQuery.isFetching ||
    locationItemsQuery.isLoading ||
    locationItemsQuery.isFetching;
  const getVariantScopeValues = useCallback(
    (variant: ContentItem, scope: 'territory' | 'division' | 'location') => {
      const keys = variantPropertyRelationKeys[scope] ?? [];
      if (keys.length === 0) return getScopeValues(variant, scope);
      const data = variant.data as unknown as Record<string, unknown> | undefined;
      const values = new Set<string>();
      keys.forEach((key) => {
        parseRelationalValue(data?.[key]).forEach((entry) => {
          if (entry) values.add(entry);
        });
      });
      return Array.from(values);
    },
    [variantPropertyRelationKeys]
  );
  const propertyScopedVariants = useMemo(() => {
    if (isTemplateItem) {
      return sortedVariants;
    }

    const isMemberVariant = (variant: ContentItem) => {
      if (!memberFilterEnabled) return true;
      const locations = getVariantScopeValues(variant, 'location');
      const divisions = getVariantScopeValues(variant, 'division');
      const territories = getVariantScopeValues(variant, 'territory');
      if (locations.length > 0) {
        return locations.some((value) => memberAccess.allowedLocations.has(value));
      }
      if (divisions.length > 0) {
        return divisions.some((value) => memberAccess.allowedDivisions.has(value));
      }
      if (territories.length > 0) {
        return territories.some((value) => memberAccess.allowedTerritories.has(value));
      }
      return false;
    };

    let next = sortedVariants;
    if (selectedProperty?.scope && selectedProperty.itemZuid) {
      next = next.filter((variant) => {
        if (selectedProperty.scope === 'territory') {
          const territories = getVariantScopeValues(variant, 'territory');
          if (territories.includes(selectedProperty.itemZuid)) return true;
          const divisions = getVariantScopeValues(variant, 'division');
          if (divisions.some((id) => divisionIdsForSelectedTerritory.has(id))) return true;
          const locations = getVariantScopeValues(variant, 'location');
          if (locations.some((id) => locationIdsForSelectedTerritory.has(id))) return true;
          return false;
        }
        if (selectedProperty.scope === 'division') {
          const divisions = getVariantScopeValues(variant, 'division');
          if (divisions.includes(selectedProperty.itemZuid)) return true;
          const locations = getVariantScopeValues(variant, 'location');
          if (locations.some((id) => locationIdsForSelectedDivision.has(id))) return true;
          return false;
        }
        return getVariantScopeValues(variant, 'location').includes(selectedProperty.itemZuid);
      });
    }
    if (memberFilterEnabled) {
      next = next.filter((variant) => isMemberVariant(variant));
    }
    return next;
  }, [
    getVariantScopeValues,
    isTerritoryScope,
    memberAccess.allowedDivisions,
    memberAccess.allowedLocations,
    memberAccess.allowedTerritories,
    memberFilterEnabled,
    divisionIdsForSelectedTerritory,
    locationIdsForSelectedDivision,
    locationIdsForSelectedTerritory,
    selectedProperty?.itemZuid,
    selectedProperty?.scope,
    sortedVariants,
    isTemplateItem
  ]);
  const filteredVariants = useMemo(() => {
    let next = propertyScopedVariants;
    if (isTerritoryScope) {
      if (variantDivisionFilter !== VARIANT_FILTER_ALL) {
        next = next.filter((variant) =>
          getVariantScopeValues(variant, 'division').includes(variantDivisionFilter)
        );
      }
      if (variantLocationFilter !== VARIANT_FILTER_ALL) {
        next = next.filter((variant) =>
          getVariantScopeValues(variant, 'location').includes(variantLocationFilter)
        );
      }
    }
    if (isDivisionScope && variantLocationFilter !== VARIANT_FILTER_ALL) {
      next = next.filter((variant) =>
        getVariantScopeValues(variant, 'location').includes(variantLocationFilter)
      );
    }
    return next;
  }, [
    getVariantScopeValues,
    isDivisionScope,
    isTerritoryScope,
    propertyScopedVariants,
    variantDivisionFilter,
    variantLocationFilter
  ]);
  const noVariantsForProperty = useMemo(
    () =>
      Boolean(
        selectedPropertyKey && !variantsQuery.isLoading && propertyScopedVariants.length === 0
      ),
    [propertyScopedVariants.length, selectedPropertyKey, variantsQuery.isLoading]
  );
  const isActiveVariantFilteredOut =
    Boolean(activeVariantZuid) &&
    !filteredVariants.some((variant) => variant.meta.ZUID === activeVariantZuid);
  const activeVariantMatchesPropertyScope = useMemo(() => {
    if (!activeVariantZuid || !selectedProperty?.scope || !selectedProperty?.itemZuid) return true;
    const activeVariant = variantMap.get(activeVariantZuid);
    if (!activeVariant) return true;
    const propertyId = selectedProperty.itemZuid;
    if (selectedProperty.scope === 'territory') {
      const territories = getVariantScopeValues(activeVariant, 'territory');
      if (territories.includes(propertyId)) return true;
      const divisions = getVariantScopeValues(activeVariant, 'division');
      if (divisions.some((id) => divisionIdsForSelectedTerritory.has(id))) return true;
      const locations = getVariantScopeValues(activeVariant, 'location');
      return locations.some((id) => locationIdsForSelectedTerritory.has(id));
    }
    if (selectedProperty.scope === 'division') {
      const divisions = getVariantScopeValues(activeVariant, 'division');
      if (divisions.includes(propertyId)) return true;
      const locations = getVariantScopeValues(activeVariant, 'location');
      return locations.some((id) => locationIdsForSelectedDivision.has(id));
    }
    const locations = getVariantScopeValues(activeVariant, 'location');
    return locations.includes(propertyId);
  }, [
    activeVariantZuid,
    divisionIdsForSelectedTerritory,
    getVariantScopeValues,
    locationIdsForSelectedDivision,
    locationIdsForSelectedTerritory,
    selectedProperty?.itemZuid,
    selectedProperty?.scope,
    variantMap
  ]);
  const showVariantScopeWarning = Boolean(
    activeVariantZuid && selectedPropertyKey && !activeVariantMatchesPropertyScope
  );
  const isVariantOutsideSelectedProperty = Boolean(
    activeVariantZuid && selectedPropertyKey && !activeVariantMatchesPropertyScope
  );
  const isStarterLayoutFieldsLocked = Boolean(
    isStarterLayoutBlockReadOnly &&
      (!selectedPropertyKey || !activeVariantMatchesPropertyScope)
  );
  const visibleVariants = useMemo(() => {
    if (!activeVariantZuid || !isActiveVariantFilteredOut || memberFilterEnabled) {
      return filteredVariants;
    }
    const activeVariant = variantMap.get(activeVariantZuid);
    if (!activeVariant) return filteredVariants;
    return [activeVariant, ...filteredVariants];
  }, [
    activeVariantZuid,
    filteredVariants,
    isActiveVariantFilteredOut,
    memberFilterEnabled,
    variantMap
  ]);
  useEffect(() => {
    setVariantDivisionFilter((prev) => (prev === VARIANT_FILTER_ALL ? prev : VARIANT_FILTER_ALL));
    setVariantLocationFilter((prev) => (prev === VARIANT_FILTER_ALL ? prev : VARIANT_FILTER_ALL));
  }, [selectedProperty?.itemZuid, selectedProperty?.scope]);
  useEffect(() => {
    if (!variantDialogOpen) return;
    const creatorIds = new Set<string>();
    visibleVariants.forEach((variant) => {
      const creatorId = resolveItemCreatedBy(variant);
      if (creatorId) creatorIds.add(creatorId);
    });
    const missing = Array.from(creatorIds).filter(
      (creatorId) => !creatorNameMap[creatorId] && !creatorRequestRef.current.has(creatorId)
    );
    if (missing.length === 0) return;
    let cancelled = false;
    missing.forEach((creatorId) => creatorRequestRef.current.add(creatorId));
    const loadCreators = async () => {
      await Promise.all(
        missing.map(async (creatorId) => {
          try {
            const response = await agent.auth.getUser(creatorId);
            const label = resolveUserLabel(response?.data);
            if (!cancelled) {
              setCreatorNameMap((prev) =>
                prev[creatorId] ? prev : { ...prev, [creatorId]: label }
              );
            }
          } catch {
            if (!cancelled) {
              setCreatorNameMap((prev) =>
                prev[creatorId] ? prev : { ...prev, [creatorId]: 'Unknown' }
              );
            }
          } finally {
            creatorRequestRef.current.delete(creatorId);
          }
        })
      );
    };
    loadCreators();
    return () => {
      cancelled = true;
    };
  }, [creatorNameMap, variantDialogOpen, visibleVariants]);
  const filteredVariantItems = useMemo(() => {
    if (!variantSearch.trim()) return visibleVariants;
    const needle = variantSearch.trim().toLowerCase();
    return visibleVariants.filter((variant) => buildItemSearchText(variant).includes(needle));
  }, [variantSearch, visibleVariants]);
  const selectedVariantLabel = useMemo(() => {
    if (!selectedVariantVersionData) return undefined;
    return resolveVariantLabel(selectedVariantVersionData);
  }, [selectedVariantVersionData]);
  const publishVariantLabel = useMemo(
    () =>
      selectedVariantLabel ??
      (selectedVariant ? resolveVariantLabel(selectedVariant) : 'Selected variant'),
    [selectedVariant, selectedVariantLabel]
  );
  const canPublishSelectedVariant =
    Boolean(currentInstance?.zuid && modelZuid && activeVariantZuid) &&
    selectedVariantVersion !== null &&
    Number.isFinite(selectedVariantVersion);
  const selectedVariantFieldSource = selectedVariantVersionData ?? selectedVariant;
  const wait = (ms: number) =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    });
  const validationMessage = 'Please fill the required fields before saving.';

  const parsley = useMemo(
    () => currentElement?.obj.templateContent ?? currentElement?.obj.content ?? '',
    [currentElement?.obj.content, currentElement?.obj.templateContent]
  );
  const previewCacheKey = useMemo(() => {
    if (!parsley || !currentInstance?.randomHash) return null;
    return buildParsleyPreviewKey(
      currentInstance.randomHash,
      previewKey,
      currentItem?.zuid,
      parsley
    );
  }, [parsley, currentInstance?.randomHash, previewKey, currentItem?.zuid]);

  const updateBlockPreviewHtml = useCallback(
    (html?: string) => {
      setCanvasElements((items) =>
        items.map((item) =>
          item.id === elementId
            ? {
                ...item,
                obj: {
                  ...item.obj,
                  htmlString: html
                }
              }
            : item
        )
      );
    },
    [elementId, setCanvasElements]
  );
  const updateElementMeta = useCallback(
    (updates: Partial<DataElement['obj']>) => {
      setCanvasElements((items) =>
        items.map((item) =>
          item.id === elementId
            ? (() => {
                const nextObj = { ...item.obj, ...updates };
                if ('content' in updates && updates.content !== undefined) {
                  nextObj.templateContent = updates.templateContent ?? updates.content;
                }
                if ('htmlString' in updates && updates.htmlString !== undefined) {
                  nextObj.templateHtmlString = updates.templateHtmlString ?? updates.htmlString;
                }
                return { ...item, obj: nextObj };
              })()
            : item
        )
      );
    },
    [elementId, setCanvasElements]
  );
  const saveOgImageInBackground = useCallback(
    ({
      instanceZuid,
      modelZuid,
      itemZuid,
      randomHash,
      blockName,
      version,
      currentOgImage
    }: {
      instanceZuid: string;
      modelZuid: string;
      itemZuid: string;
      randomHash: string;
      blockName: string;
      version: number | null;
      currentOgImage?: string | null;
    }) => {
      if (!instanceZuid || !modelZuid || !itemZuid || !randomHash || !blockName) return;

      void (async () => {
        try {
          const previewUrl = buildBlockPreviewUrl(randomHash, blockName, itemZuid, version);
          if (!previewUrl) return;

          const screenshotUrl = buildBlockScreenshotUrl(previewUrl);
          if (!screenshotUrl) return;

          let generatedOgImage = '';
          const response = await fetch(screenshotUrl, { cache: 'no-store' });
          if (response.ok) {
            const contentType = response.headers.get('content-type') ?? '';
            if (contentType.includes('application/json')) {
              const payload = await response.json().catch(() => null);
              generatedOgImage = extractScreenshotUrl(payload);
            } else if (contentType.startsWith('text/')) {
              const text = await response.text().catch(() => '');
              if (text.trim().startsWith('http')) {
                generatedOgImage = text.trim();
              }
            } else {
              generatedOgImage = response.url || screenshotUrl;
            }
          }

          if (!generatedOgImage) {
            generatedOgImage = screenshotUrl || BLOCK_PLACEHOLDER_SRC;
          }
          if (!generatedOgImage || generatedOgImage === currentOgImage) return;

          await agent.item.patchItem(instanceZuid, modelZuid, itemZuid, { og_image: generatedOgImage });
        } catch {
          // Ignore OG image generation failures.
        }
      })();
    },
    []
  );
  const refreshBlockPreviewInBackground = useCallback(
    ({
      parsley,
      randomHash,
      previewKey,
      itemZuid,
      previewCacheKey,
      baselineHtml
    }: {
      parsley: string;
      randomHash: string;
      previewKey?: string;
      itemZuid?: string;
      previewCacheKey: readonly unknown[] | null;
      baselineHtml: string;
    }) => {
      const requestId = previewRefreshRequestRef.current + 1;
      previewRefreshRequestRef.current = requestId;
      setIsPreviewRefreshing(true);

      void (async () => {
        try {
          const delays = [0, 200, 450, 700, 1000, 1400];
          let resolvedHtml = '';
          let lastHtml = baselineHtml;

          for (const delay of delays) {
            if (delay) await wait(delay);
            if (previewRefreshRequestRef.current !== requestId) return;

            const html = await fetchParsleyPreview(parsley, randomHash, previewKey, itemZuid);
            if (previewRefreshRequestRef.current !== requestId) return;

            resolvedHtml = html;
            if (html && html !== lastHtml) {
              lastHtml = html;
              if (previewCacheKey) {
                queryClient.setQueryData(previewCacheKey, html);
              }
              committedPreviewRef.current = html;
            }
            if (html && html !== baselineHtml) {
              break;
            }
          }

          if (previewRefreshRequestRef.current !== requestId) return;
          if (resolvedHtml && previewCacheKey) {
            queryClient.setQueryData(previewCacheKey, resolvedHtml);
          }
        } catch {
          if (previewRefreshRequestRef.current === requestId) {
            queryClient.invalidateQueries({ queryKey: ['parsley-preview'] });
          }
        } finally {
          if (previewRefreshRequestRef.current === requestId) {
            setIsPreviewRefreshing(false);
          }
        }
      })();
    },
    [queryClient]
  );

  const buildFieldValuesFromVariant = useCallback(
    (variant: ContentItem) =>
      fieldDescriptors.reduce<Record<string, FieldValue>>((acc, descriptor) => {
        const key = descriptor.keyText;
        if (!key) return acc;
        const value = variant.data?.[key as keyof typeof variant.data];
        if (descriptor.isRelational) {
          acc[key] = parseRelationalValue(value);
        } else if (descriptor.isYesNo) {
          acc[key] = isTruthyValue(value) ? '1' : '0';
        } else if (descriptor.dateInputType) {
          acc[key] = normalizeDateFieldValue(value, descriptor.dateInputType);
        } else if (descriptor.isImage) {
          acc[key] = resolveImageValue(value) ?? '';
        } else {
          acc[key] = value === null || value === undefined ? '' : String(value);
        }
        return acc;
      }, {}),
    [fieldDescriptors]
  );
  const hasMissingRequiredForValues = useCallback(
    (values: Record<string, FieldValue>) =>
      fieldDescriptors.some((descriptor) => {
        if (!descriptor.isRequired) return false;
        return isFieldValueEmpty(values[descriptor.keyText], descriptor);
      }),
    [fieldDescriptors]
  );
  const hasMissingRequiredForVariant = useCallback(
    (variant?: ContentItem) => {
      if (!variant) return false;
      return hasMissingRequiredForValues(buildFieldValuesFromVariant(variant));
    },
    [buildFieldValuesFromVariant, hasMissingRequiredForValues]
  );

  useEffect(() => {
    if (!selectedVariantFieldSource) {
      setFieldValues({});
      setInitialFieldValues({});
      setFieldValidationErrors({});
      setHasAttemptedSave(false);
      updateElementMeta({ blockHasMissingRequiredFields: undefined });
      if (committedPreviewRef.current === undefined) {
        committedPreviewRef.current = currentElement?.obj.htmlString;
      }
      return;
    }

    const nextValues = buildFieldValuesFromVariant(selectedVariantFieldSource);
    const nextHasMissingRequired = hasMissingRequiredForValues(nextValues);

    setFieldValues(nextValues);
    setInitialFieldValues(nextValues);
    setFieldSaveError(null);
    setFieldValidationErrors({});
    setHasAttemptedSave(false);
    updateElementMeta({
      blockHasMissingRequiredFields: nextHasMissingRequired || undefined
    });
    if (committedPreviewRef.current === undefined) {
      const cachedPreview = previewCacheKey ? queryClient.getQueryData(previewCacheKey) : undefined;
      committedPreviewRef.current =
        typeof cachedPreview === 'string' ? cachedPreview : currentElement?.obj.htmlString;
    }
  }, [
    fields,
    fieldDescriptorMap,
    buildFieldValuesFromVariant,
    hasMissingRequiredForValues,
    selectedVariantFieldSource,
    previewCacheKey,
    queryClient,
    updateElementMeta
  ]);

  const validateRequiredFields = useCallback(
    (values: Record<string, FieldValue>) => {
      const errors: Record<string, string> = {};
      fieldDescriptors.forEach((descriptor) => {
        if (!descriptor.isRequired) return;
        const value = values[descriptor.keyText];
        if (isFieldValueEmpty(value, descriptor)) {
          errors[descriptor.keyText] = `${descriptor.labelText} is required.`;
        }
      });
      return errors;
    },
    [fieldDescriptors]
  );

  useEffect(() => {
    if (!hasAttemptedSave) return;
    const errors = validateRequiredFields(fieldValues);
    setFieldValidationErrors(errors);
    if (Object.keys(errors).length === 0 && fieldSaveError === validationMessage) {
      setFieldSaveError(null);
    }
  }, [fieldValues, fieldSaveError, hasAttemptedSave, validateRequiredFields, validationMessage]);

  const hasFieldChanges = useMemo(
    () =>
      Object.keys(fieldValues).some(
        (key) => !areFieldValuesEqual(fieldValues[key], initialFieldValues[key])
      ),
    [fieldValues, initialFieldValues]
  );
  const requiredFieldCount = useMemo(
    () => fieldDescriptors.filter((descriptor) => descriptor.isRequired).length,
    [fieldDescriptors]
  );
  const missingRequiredCount = useMemo(
    () =>
      fieldDescriptors.filter((descriptor) => {
        if (!descriptor.isRequired) return false;
        const value = fieldValues[descriptor.keyText];
        return isFieldValueEmpty(value, descriptor);
      }).length,
    [fieldDescriptors, fieldValues]
  );
  const hasMissingRequired = missingRequiredCount > 0;
  const hasValidationErrors = Object.keys(fieldValidationErrors).length > 0;
  const showDraftOverlay = hasFieldChanges;
  const isBlockUpdating = blockUpdateCount > 0;
  const isFieldsBusy = isPreviewLoading || isBlockUpdating;
  const showLoadingIndicator = isFieldsBusy || isPreviewRefreshing;
  const showStaleIndicator = hasFieldChanges && !showLoadingIndicator;
  const saveStatusLabel = isFieldsBusy
    ? 'Updating preview...'
    : isPreviewRefreshing
      ? 'Preview updating...'
    : hasFieldChanges
      ? 'Unsaved changes'
      : 'All changes saved';

  const handleFieldChange = useCallback((key: string, value: FieldValue) => {
    setFieldValues((prev) => {
      if (areFieldValuesEqual(prev[key], value)) return prev;
      return { ...prev, [key]: value };
    });
  }, []);

  const handleSaveFields = async () => {
    if (isStarterLayoutFieldsLocked) {
      appToast.error(
        'Fields are locked',
        'Starter-layout block fields can only be edited when the variant matches the current property.'
      );
      return;
    }
    if (!selectedVariant || !modelZuid) return;
    const selectedVariantZuid = selectedVariant.meta?.ZUID;
    if (!selectedVariantZuid) return;
    setHasAttemptedSave(true);
    const validationErrors = validateRequiredFields(fieldValues);
    if (Object.keys(validationErrors).length > 0) {
      setFieldValidationErrors(validationErrors);
      setFieldSaveError(validationMessage);
      appToast.error('Required fields missing', validationMessage);
      return;
    }

    setFieldValidationErrors({});
    setFieldSaveError(null);
    const payload: Record<string, unknown> = {};
    Object.entries(fieldValues).forEach(([key, value]) => {
      const descriptor = fieldDescriptorMap.get(key);
      if (descriptor?.isRelational) {
        const values = parseRelationalValue(value);
        payload[key] = descriptor.isMultiRelation ? values.join(',') : (values[0] ?? '');
      } else if (descriptor?.dateInputType) {
        const rawValue = Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
        if (descriptor.dateInputType === 'date') {
          payload[key] = normalizeDateFieldValue(rawValue, 'date');
        } else {
          payload[key] = normalizeDateFieldValue(rawValue, 'datetime-local');
        }
      } else if (descriptor?.isYesNo) {
        const rawValue = Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
        payload[key] = isTruthyValue(rawValue) ? 1 : 0;
      } else if (descriptor?.isImage) {
        const rawValue = Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
        payload[key] = resolveMediaValueForStorage(rawValue);
      } else {
        payload[key] = Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
      }
    });
    const fallbackHtml = committedPreviewRef.current ?? currentElement?.obj.htmlString;
    const baselineHtml = fallbackHtml ?? '';
    startBlockUpdate(elementId);
    setIsPreviewLoading(true);

    try {
      const updatedVariant = await saveItemFields({
        instanceZuid: currentInstance?.zuid,
        modelZuid,
        itemZuid: selectedVariantZuid,
        data: payload
      });

      const versionsRefetch = await variantVersionsQuery.refetch();
      const refreshedVersionItems = (versionsRefetch.data?.data ?? variantVersionsQuery.data?.data ?? [])
        .slice()
        .sort((a, b) => (resolveItemVersion(b) ?? 0) - (resolveItemVersion(a) ?? 0));
      const latestVersionItem = refreshedVersionItems[0];
      const committedVariant = latestVersionItem ?? updatedVariant;
      const committedVariantVersion =
        resolveItemVersion(latestVersionItem) ?? resolveItemVersion(updatedVariant) ?? null;
      const committedFieldValues = buildFieldValuesFromVariant(committedVariant);
      setFieldValues(committedFieldValues);
      setInitialFieldValues(committedFieldValues);
      setSelectedVariantVersion(committedVariantVersion);

      const resolvedBlockName = blockName || blockModel?.obj.blockName;
      if (
        resolvedBlockName &&
        currentInstance?.zuid &&
        currentInstance?.randomHash &&
        committedVariantVersion !== null &&
        selectedVariantZuid
      ) {
        saveOgImageInBackground({
          instanceZuid: currentInstance.zuid,
          modelZuid,
          itemZuid: selectedVariantZuid,
          randomHash: currentInstance.randomHash,
          blockName: resolvedBlockName,
          version: committedVariantVersion,
          currentOgImage: committedVariant.data?.og_image ?? null
        });
      }
      if (previewCacheKey) {
        queryClient.removeQueries({ queryKey: previewCacheKey });
      }
      handleVariantChange(selectedVariantZuid, {
        variantVersion: committedVariantVersion,
        variantData: committedVariant
      });

      if (parsley && currentInstance?.randomHash) {
        refreshBlockPreviewInBackground({
          parsley,
          randomHash: currentInstance.randomHash,
          previewKey,
          itemZuid: currentItem?.zuid,
          previewCacheKey,
          baselineHtml
        });
      }

      appToast.success('Block fields saved');
    } catch (error) {
      if (fallbackHtml !== undefined) {
        updateBlockPreviewHtml(fallbackHtml);
      }
      const message =
        error instanceof Error ? error.message : 'Unable to save fields. Please try again.';
      setFieldSaveError(message);
      appToast.error('Unable to save fields', message);
    } finally {
      setIsPreviewLoading(false);
      stopBlockUpdate(elementId);
    }
  };

  const handleCreateVariant = async () => {
    if (!modelZuid) return;
    setCreateVariantError(null);

    const trimmed = newVariantName.trim();
    const data: Record<string, unknown> = {};
    fieldDescriptors.forEach((descriptor) => {
      const key = descriptor.keyText;
      if (!key) return;
      data[key] = null;
    });
    data.og_image = BLOCK_PLACEHOLDER_SRC;
    if (selectedProperty?.scope && selectedProperty.itemZuid) {
      const selectedPropertyIdsByScope: Record<'territory' | 'division' | 'location', string[]> = {
        territory: [],
        division: [],
        location: []
      };
      selectedPropertyIdsByScope[selectedProperty.scope] = [selectedProperty.itemZuid];
      const selectedPropertyIdSet = new Set([selectedProperty.itemZuid]);
      const selectedPropertyItem = (selectedPropertyQuery.data?.data ?? []).find((item) =>
        isItemInAllowedSet(item, selectedPropertyIdSet)
      );

      if (selectedProperty.scope === 'location') {
        const divisionIds = selectedPropertyItem
          ? getScopeValues(selectedPropertyItem, 'division')
          : [];
        if (divisionIds.length > 0) {
          selectedPropertyIdsByScope.division = divisionIds;
        }
        let territoryIds = selectedPropertyItem
          ? getScopeValues(selectedPropertyItem, 'territory')
          : [];
        if (territoryIds.length === 0 && divisionIds.length > 0) {
          const divisionIdSet = new Set(divisionIds);
          const derivedTerritoryIds = new Set<string>();
          divisionItems.forEach((item) => {
            if (!isItemInAllowedSet(item, divisionIdSet)) return;
            getScopeValues(item, 'territory').forEach((id) => {
              if (id) derivedTerritoryIds.add(id);
            });
          });
          territoryIds = Array.from(derivedTerritoryIds);
        }
        if (territoryIds.length > 0) {
          selectedPropertyIdsByScope.territory = territoryIds;
        }
      }

      if (selectedProperty.scope === 'division') {
        const selectedDivisionItem =
          selectedPropertyItem ??
          divisionItems.find((item) => isItemInAllowedSet(item, selectedPropertyIdSet));
        const territoryIds = selectedDivisionItem
          ? getScopeValues(selectedDivisionItem, 'territory')
          : [];
        if (territoryIds.length > 0) {
          selectedPropertyIdsByScope.territory = territoryIds;
        }
      }

      fieldDescriptors.forEach((descriptor) => {
        if (!descriptor.isRelational) return;
        const scope = getScopeForModelZuid(descriptor.relationalModelZuid);
        if (!scope) return;
        const key = descriptor.keyText;
        if (!key) return;
        const scopeIds = Array.from(new Set(selectedPropertyIdsByScope[scope])).filter(Boolean);
        if (scopeIds.length === 0) return;
        data[key] = scopeIds[0];
      });
    }
    const resolveCreatedVariantZuid = (created: unknown) => {
      if (!created || typeof created !== 'object') return null;
      const direct = created as { meta?: { ZUID?: string | null } };
      if (direct.meta?.ZUID) return direct.meta.ZUID;
      const wrapped = created as { data?: { meta?: { ZUID?: string | null } } };
      if (wrapped.data?.meta?.ZUID) return wrapped.data.meta.ZUID;
      const flat = created as { ZUID?: string | null };
      if (flat.ZUID) return flat.ZUID;
      const flatData = created as { data?: { ZUID?: string | null } };
      if (flatData.data?.ZUID) return flatData.data.ZUID;
      return null;
    };

    const findVariantByName = (variants: ContentItem[], desired: string, key?: string | null) => {
      if (!desired) return null;
      const needle = desired.trim();
      return (
        variants.find((variant) => {
          const data = variant.data as unknown as Record<string, unknown> | undefined;
          if (key && data?.[key] === needle) return true;
          if (variant.web?.metaTitle === needle) return true;
          return resolveVariantLabel(variant) === needle;
        }) ?? null
      );
    };

    try {
      const created = await createItem({
        modelZuid,
        data,
        web: {
          metaTitle: trimmed,
          canonicalTagMode: 1
        },
        meta: {
          langID: 1,
          contentModelZUID: modelZuid
        }
      });
      setNewVariantName('');
      setCreateVariantOpen(false);
      appToast.success('Variant created');

      const newVariantZuid = resolveCreatedVariantZuid(created);
      if (newVariantZuid) {
        handleVariantChange(newVariantZuid);
        await variantsQuery.refetch();
        return;
      }

      const refetchResult = await variantsQuery.refetch();
      const refreshed = refetchResult.data ?? variantsQuery.data ?? [];
      const matchedByName = findVariantByName(refreshed, trimmed, primaryFieldKey);
      if (matchedByName?.meta?.ZUID) {
        handleVariantChange(matchedByName.meta.ZUID);
        return;
      }

      const latest = refreshed
        .slice()
        .sort(
          (a, b) =>
            new Date(b.web?.updatedAt ?? b.meta?.updatedAt ?? 0).getTime() -
            new Date(a.web?.updatedAt ?? a.meta?.updatedAt ?? 0).getTime()
        )[0];
      if (latest?.meta?.ZUID) {
        handleVariantChange(latest.meta.ZUID);
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to create variant. Please try again.';
      setCreateVariantError(message);
      appToast.error('Unable to create variant', message);
    }
  };

  const mediaOptions = useMemo(() => mediaQuery.data?.images ?? [], [mediaQuery.data?.images]);
  const mediaPreviewMap = useMemo(() => {
    const map = new Map<string, string>();
    mediaOptions.forEach((option) => {
      const id = String(option.id ?? '').trim();
      const url = String(option.obj.previewImage ?? option.obj.content ?? '').trim();
      if (id && url) map.set(id, url);
      if (url) map.set(url, url);
    });
    return map;
  }, [mediaOptions]);
  const resolveMediaValueForStorage = useCallback(
    (rawValue: unknown) => {
      const value = String(rawValue ?? '').trim();
      if (!value) return '';
      const byId = mediaOptions.find((option) => String(option.id ?? '').trim() === value);
      if (byId) {
        return String(byId.id ?? '').trim() || value;
      }
      const byUrl = mediaOptions.find(
        (option) => String(option.obj.content ?? '').trim() === value
      );
      if (byUrl) {
        return String(byUrl.id ?? '').trim() || value;
      }
      return value;
    },
    [mediaOptions]
  );

  const openMediaPicker = useCallback((fieldKey: string) => {
    const value = fieldValues[fieldKey];
    const nextValue = Array.isArray(value) ? String(value[0] ?? '') : String(value ?? '');
    setActiveMediaFieldKey(fieldKey);
    setPendingMediaContent(nextValue);
    setMediaOpen(true);
  }, [fieldValues]);

  const handleApplyPendingMedia = useCallback(() => {
    if (!activeMediaFieldKey) return;
    const nextValue = pendingMediaContent.trim();
    if (!nextValue) return;
    handleFieldChange(activeMediaFieldKey, resolveMediaValueForStorage(nextValue));
    setActiveMediaFieldKey(null);
    setPendingMediaContent('');
    setMediaOpen(false);
  }, [activeMediaFieldKey, handleFieldChange, pendingMediaContent, resolveMediaValueForStorage]);

  const handleUploadMediaFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const uploaded = await uploadMediaMutation.mutateAsync({ file });
      const uploadedUrl = resolveUploadedMediaUrl(uploaded);
      if (!uploadedUrl) {
        throw new Error('Upload completed but no media URL was returned.');
      }

      setPendingMediaContent(uploadedUrl);
      appToast.success('Media uploaded', `${resolveUploadedMediaLabel(uploaded)} added to DAM.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to upload media.';
      appToast.error('Upload failed', message);
    }
  };

  useEffect(() => {
    const html = currentElement?.obj?.htmlString;
    if (html && !isVariantPlaceholderHtml(html)) {
      lastPreviewHtmlRef.current = html;
    }
  }, [currentElement?.obj?.htmlString]);

  const handleMediaOpenChange = useCallback((nextOpen: boolean) => {
    setMediaOpen(nextOpen);
    if (!nextOpen) {
      setActiveMediaFieldKey(null);
      setPendingMediaContent('');
    }
  }, []);

  const duplicateBlock = () => {
    setCanvasElements((items) => {
      const idx = items.findIndex((item) => item.id === elementId);
      if (idx === -1) return items;

      const source = items[idx];
      const newId = `${source.id}-copy-${Date.now()}`;
      const cloned: DataElement = {
        ...source,
        id: newId,
        parentColumnId: source.parentColumnId,
        obj: { ...source.obj, htmlId: undefined }
      };

      const next: DataElement[] = [];
      for (const item of items) {
        next.push(item);
        if (item.id === elementId) {
          next.push(cloned);
        }
      }
      return next;
    });
  };

  const deleteBlock = () => {
    setCanvasElements((items) => items.filter((item) => item.id !== elementId));
  };

  const handleVariantChange = (
    variantZuid: string,
    options?: {
      variantVersion?: number | null;
      variantData?: ContentItem;
    }
  ) => {
    const resolvedBlockName = blockName || blockModel?.obj.blockName;
    if (!resolvedBlockName) return;
    const nextVariant = variantZuid ? variantMap.get(variantZuid) : undefined;
    const resolvedVersion =
      options?.variantVersion ??
      resolveItemVersion(options?.variantData) ??
      resolveItemVersion(nextVariant);
    const variantVersion = variantZuid ? (resolvedVersion ?? null) : null;
    const parsley = buildBlockParsley(resolvedBlockName, variantZuid || undefined, variantVersion);
    const html = buildBlockHtml(parsley);
    const previewImage =
      options?.variantData?.data?.og_image ??
      nextVariant?.data?.og_image ??
      currentElement?.obj.previewImage;
    const variantData = options?.variantData ?? nextVariant;
    const hasMissingRequired = hasMissingRequiredForVariant(variantData);

    updateElementMeta({
      content: parsley,
      htmlString: html,
      blockVariantZuid: variantZuid || undefined,
      blockVariantVersion: variantVersion ?? undefined,
      blockHasMissingRequiredFields: hasMissingRequired || undefined,
      blockName: resolvedBlockName,
      modelZuid: modelZuid,
      previewImage
    });
  };

  const hasPropertyContext = Boolean(selectedPropertyKey);
  const noVariantsAvailable = sortedVariants.length === 0;
  const shouldShowEmptyPlaceholder = isStarterLayoutBlockReadOnly
    ? false
    : hasPropertyContext
      ? noVariantsForProperty
      : noVariantsAvailable;
  const shouldShowSelectPlaceholder =
    !isStarterLayoutFieldsLocked && !shouldShowEmptyPlaceholder && !activeVariantZuid;

  useEffect(() => {
    const templateHtmlString = currentElement?.obj?.templateHtmlString;
    const nextHtml = shouldShowEmptyPlaceholder
      ? EMPTY_VARIANT_PLACEHOLDER_HTML
      : shouldShowSelectPlaceholder
        ? SELECT_VARIANT_PLACEHOLDER_HTML
        : '';

    if (nextHtml) {
      if (currentElement?.obj?.htmlString === nextHtml) return;
      updateElementMeta({
        htmlString: nextHtml,
        ...(templateHtmlString ? { templateHtmlString } : {})
      });
      return;
    }

    const currentHtml = currentElement?.obj?.htmlString;
    if (currentHtml && isVariantPlaceholderHtml(currentHtml)) {
      const restoreHtml = lastPreviewHtmlRef.current ?? templateHtmlString;
      if (restoreHtml && restoreHtml !== currentHtml) {
        updateElementMeta({
          htmlString: restoreHtml,
          ...(templateHtmlString ? { templateHtmlString } : {})
        });
      }
    }
  }, [
    activeVariantZuid,
    currentElement?.obj?.htmlString,
    currentElement?.obj?.templateHtmlString,
    noVariantsForProperty,
    selectedPropertyKey,
    isStarterLayoutFieldsLocked,
    shouldShowEmptyPlaceholder,
    shouldShowSelectPlaceholder
  ]);

  const mediaLibraryContent = (
    <MediaLibraryPicker
      kind="image"
      options={mediaOptions}
      selectedValue={pendingMediaContent}
      isLoading={mediaQuery.isLoading}
      isError={mediaQuery.isError}
      uploadPending={uploadMediaMutation.isPending}
      open={mediaOpen}
      onSelectedValueChange={setPendingMediaContent}
      onUploadClick={() => mediaUploadInputRef.current?.click()}
      onApply={handleApplyPendingMedia}
      onClose={() => handleMediaOpenChange(false)}
    />
  );
  const shouldShowFieldsSection = Boolean(
    modelZuid && selectedVariant && activeVariantMatchesPropertyScope
  );

  const panelContent = (
    <div className="space-y-4">
      <input
        ref={mediaUploadInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleUploadMediaFile}
      />
      <div className="flex items-center justify-between">
        <div>
          <p className="text-lg font-semibold text-foreground">{label}</p>
          {showModelMeta && (
            <p className="mt-1 text-xs text-muted-foreground">
              Model: <span className="font-medium text-foreground">{modelLabel}</span>
            </p>
          )}
          {showVariantScopeWarning && (
            <p className="mt-2 text-xs text-amber-600">
              This variant is not linked to {selectedPropertyContextLabel || 'this property'}.
            </p>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground hover:text-foreground"
            onClick={duplicateBlock}
            aria-label="Duplicate block"
          >
            <Copy className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground hover:text-red-500"
            onClick={deleteBlock}
            aria-label="Delete block"
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>

      <PropertiesSection
        title="Variants"
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-2 px-2 text-xs font-semibold"
            onClick={() => setCreateVariantOpen(true)}
            disabled={!modelZuid || isCreatingVariant}
          >
            <Plus className="size-3.5" />
            New
          </Button>
        }
      >
        <div className="space-y-2">
          <Label className="text-xs mb-1 font-semibold">Active variant</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full h-10 justify-between font-semibold"
            onClick={() => {
              setVariantSearch('');
              setVariantDialogOpen(true);
            }}
            disabled={!modelZuid || variantsQuery.isLoading || visibleVariants.length === 0}
          >
            <span className="min-w-0 truncate">
              {selectedVariantLabel ??
                (variantsQuery.isLoading
                  ? 'Loading variants...'
                  : sortedVariants.length === 0
                    ? 'No variants available'
                    : visibleVariants.length === 0
                      ? 'No variants match filters'
                      : 'Select variant')}
            </span>
            <ExternalLink
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </Button>
          {selectedVariant && (
            <div className="space-y-1 pt-1">
              <Label className="text-xs font-semibold">Version</Label>
              <Select
                value={selectedVariantVersion !== null ? String(selectedVariantVersion) : undefined}
                onValueChange={(value) => {
                  if (isVariantOutsideSelectedProperty) return;
                  const nextVersion = Number.parseInt(value, 10);
                  if (Number.isNaN(nextVersion)) return;
                  setSelectedVariantVersion(nextVersion);
                  if (selectedVariant?.meta?.ZUID) {
                    const nextVariantData = variantVersions.find(
                      (versionItem) => resolveItemVersion(versionItem) === nextVersion
                    );
                    handleVariantChange(selectedVariant.meta.ZUID, {
                      variantVersion: nextVersion,
                      variantData: nextVariantData
                    });
                  }
                }}
                disabled={
                  variantVersionsQuery.isLoading ||
                  variantVersions.length === 0 ||
                  isVariantOutsideSelectedProperty
                }
              >
                <SelectTrigger className="h-9 w-full cursor-pointer text-xs">
                  <SelectValue
                    placeholder={
                      variantVersionsQuery.isLoading
                        ? 'Loading versions...'
                        : 'No versions available'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {variantVersions.map((versionItem, index) => {
                    const version = resolveItemVersion(versionItem);
                    if (version === null) return null;
                    const updatedAtLabel = formatDateTime(resolveItemUpdatedAt(versionItem));
                    const isVersionPublished =
                      publishedVersion !== null && publishedVersion === version;
                    return (
                      <SelectItem
                        key={`${versionItem.meta?.ZUID ?? 'variant'}-${version}-${index}`}
                        value={String(version)}
                        className="cursor-pointer [&[data-highlighted]_.version-updated-at]:text-white [&[data-highlighted]_.version-published]:text-white"
                      >
                        <span className="font-medium">v{version}</span>
                        {isVersionPublished && (
                          <span className="version-published ml-2 inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="size-3" />
                            Published
                          </span>
                        )}
                        {updatedAtLabel ? (
                          <span className="version-updated-at ml-2 text-muted-foreground">
                            · {updatedAtLabel}
                          </span>
                        ) : null}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              {variantVersionsQuery.isError && (
                <p className="text-xs text-muted-foreground">Unable to load versions right now.</p>
              )}
              <div className="flex items-center justify-between gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1 px-1.5 text-xs text-muted-foreground"
                  disabled
                >
                  <CheckCircle2 className="size-3.5" />
                  Saved
                </Button>
                {publishingsQuery.isLoading ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Loader2 className="size-3 animate-spin" />
                    Checking publish status...
                  </span>
                ) : isSelectedVariantPublished ? (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="size-3.5" />
                    Published
                  </span>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 gap-1.5 bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    disabled={
                      !canPublishSelectedVariant ||
                      isPublishingVariant ||
                      isVariantOutsideSelectedProperty
                    }
                    onClick={() => {
                      setPublishError(null);
                      setPublishConfirmOpen(true);
                    }}
                  >
                    <CloudUpload className="size-3.5" />
                    Publish
                  </Button>
                )}
              </div>
              {publishingsQuery.isError && (
                <p className="text-xs text-muted-foreground">
                  Unable to load publish status right now.
                </p>
              )}
            </div>
          )}
          {!modelZuid && (
            <p className="mt-2 text-xs text-muted-foreground">
              Select a block model to load or create variants.
            </p>
          )}
          {modelZuid && sortedVariants.length > 0 && filteredVariants.length === 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              There are no variants for {selectedPropertyContextLabel || 'this property'}. Create
              one to start designing this block.
            </p>
          )}
          {modelZuid && !variantsQuery.isLoading && sortedVariants.length === 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              No variants yet. Create one to start designing this block.
            </p>
          )}
          <Dialog
            open={variantDialogOpen}
            onOpenChange={(nextOpen) => {
              setVariantDialogOpen(nextOpen);
              if (!nextOpen) {
                setVariantSearch('');
                setDivisionFilterSearch('');
                setLocationFilterSearch('');
                setDivisionFilterOpen(false);
                setLocationFilterOpen(false);
              }
            }}
          >
            <DialogContent className="max-w-3xl sm:max-w-3xl max-h-[85vh] overflow-hidden p-0">
              <div className="flex max-h-[85vh] flex-col">
                <div className="border-b border-border/70 px-5 pb-4 pt-5 pr-10">
                  <DialogHeader className="gap-1">
                    <DialogTitle>Select variant</DialogTitle>
                    <DialogDescription>
                      {(blockModel?.name || blockName || 'Block variant').toString()}
                    </DialogDescription>
                  </DialogHeader>
                  {selectedProperty?.itemZuid && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>Showing items from</span>
                      {selectedPropertyQuery.isLoading ? (
                        <span className="flex items-center gap-2 text-muted-foreground">
                          <Loader2 className="size-3 animate-spin" />
                          Loading property...
                        </span>
                      ) : (
                        <span className="min-w-0 truncate font-semibold text-foreground">
                          {selectedPropertyContextLabel}
                        </span>
                      )}
                      {selectedPropertyScopeLabel && (
                        <span className="rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {selectedPropertyScopeLabel}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {activeVariantZuid ? 1 : 0} selected · {filteredVariantItems.length} shown /{' '}
                      {visibleVariants.length}
                    </span>
                  </div>
                  <div className="mt-3">
                    <Input
                      value={variantSearch}
                      onChange={(event) => setVariantSearch(event.target.value)}
                      placeholder="Filter variants..."
                      disabled={variantsQuery.isLoading}
                    />
                  </div>
                  {(isTerritoryScope || isDivisionScope) && (
                    <div className="mt-4 rounded-xl border border-border/70 bg-background/70 p-3 shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-foreground">Filter variants</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                            {filteredVariants.length} matches
                          </span>
                          {hasVariantFilters && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isVariantFilterPending}
                              onClick={() => {
                                if (isVariantFilterPending) return;
                                setVariantDivisionFilter(VARIANT_FILTER_ALL);
                                setVariantLocationFilter(VARIANT_FILTER_ALL);
                                setDivisionFilterSearch('');
                                setLocationFilterSearch('');
                              }}
                            >
                              Clear filters
                            </Button>
                          )}
                        </div>
                      </div>
                      {hasVariantFilters && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {variantDivisionFilter !== VARIANT_FILTER_ALL && (
                            <button
                              type="button"
                              className="inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary transition-colors hover:border-primary/55 hover:bg-primary/15"
                              onClick={() => setVariantDivisionFilter(VARIANT_FILTER_ALL)}
                            >
                              Division: {selectedDivisionLabel}
                              <span className="text-primary/80">×</span>
                            </button>
                          )}
                          {variantLocationFilter !== VARIANT_FILTER_ALL && (
                            <button
                              type="button"
                              className="inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary transition-colors hover:border-primary/55 hover:bg-primary/15"
                              onClick={() => setVariantLocationFilter(VARIANT_FILTER_ALL)}
                            >
                              Location: {selectedLocationLabel}
                              <span className="text-primary/80">×</span>
                            </button>
                          )}
                        </div>
                      )}
                      {isTerritoryScope && (
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label className="text-[11px] font-semibold">Division</Label>
                            <Popover
                              open={divisionFilterOpen}
                              onOpenChange={(nextOpen) => {
                                setDivisionFilterOpen(nextOpen);
                                if (!nextOpen) setDivisionFilterSearch('');
                              }}
                            >
                              <PopoverTrigger asChild>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-8 w-full justify-between text-xs"
                                  disabled={isVariantFilterPending}
                                >
                                  {isVariantFilterPending ? (
                                    <span className="flex items-center gap-2 text-muted-foreground">
                                      <Loader2 className="size-3 animate-spin" />
                                      Loading divisions...
                                    </span>
                                  ) : (
                                    <span className="min-w-0 truncate">
                                      {selectedDivisionLabel}
                                    </span>
                                  )}
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent
                                align="start"
                                className="w-[260px] p-2"
                              >
                                <Command shouldFilter={false}>
                                  <CommandInput
                                    placeholder="Search divisions..."
                                    value={divisionFilterSearch}
                                    onValueChange={setDivisionFilterSearch}
                                  />
                                  <CommandList className="max-h-60">
                                    <CommandEmpty>
                                      {divisionItemsQuery.isLoading
                                        ? 'Loading...'
                                        : 'No matching divisions.'}
                                    </CommandEmpty>
                                    {!divisionFilterSearch.trim() && (
                                      <CommandItem
                                        value="all"
                                        onSelect={() => {
                                          if (isVariantFilterPending) return;
                                          setVariantDivisionFilter(VARIANT_FILTER_ALL);
                                          setVariantLocationFilter(VARIANT_FILTER_ALL);
                                          setDivisionFilterOpen(false);
                                        }}
                                      >
                                        All divisions
                                      </CommandItem>
                                    )}
                                    {filteredDivisionOptions.map((option) => (
                                      <CommandItem
                                        key={option.id}
                                        value={option.label}
                                        onSelect={() => {
                                          if (isVariantFilterPending) return;
                                          setVariantDivisionFilter(option.id);
                                          setVariantLocationFilter(VARIANT_FILTER_ALL);
                                          setDivisionFilterOpen(false);
                                        }}
                                      >
                                        {option.label}
                                      </CommandItem>
                                    ))}
                                  </CommandList>
                                </Command>
                              </PopoverContent>
                            </Popover>
                            {!divisionItemsQuery.isLoading &&
                              !isVariantFilterPending &&
                              filteredDivisionOptions.length === 0 && (
                                <p className="text-[11px] text-muted-foreground">
                                  No divisions found.
                                </p>
                              )}
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-[11px] font-semibold">Location</Label>
                            <Popover
                              open={locationFilterOpen}
                              onOpenChange={(nextOpen) => {
                                setLocationFilterOpen(nextOpen);
                                if (!nextOpen) setLocationFilterSearch('');
                              }}
                            >
                              <PopoverTrigger asChild>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-8 w-full justify-between text-xs"
                                  disabled={!isLocationFilterEnabled || isVariantFilterPending}
                                >
                                  {isVariantFilterPending ? (
                                    <span className="flex items-center gap-2 text-muted-foreground">
                                      <Loader2 className="size-3 animate-spin" />
                                      Loading locations...
                                    </span>
                                  ) : (
                                    <span className="min-w-0 truncate">
                                      {selectedLocationLabel}
                                    </span>
                                  )}
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent
                                align="start"
                                className="w-[260px] p-2"
                              >
                                <Command shouldFilter={false}>
                                  <CommandInput
                                    placeholder="Search locations..."
                                    value={locationFilterSearch}
                                    onValueChange={setLocationFilterSearch}
                                  />
                                  <CommandList className="max-h-60">
                                    <CommandEmpty>
                                      {locationItemsQuery.isLoading
                                        ? 'Loading...'
                                        : 'No matching locations.'}
                                    </CommandEmpty>
                                    {!locationFilterSearch.trim() && (
                                      <CommandItem
                                        value="all"
                                        onSelect={() => {
                                          if (isVariantFilterPending) return;
                                          setVariantLocationFilter(VARIANT_FILTER_ALL);
                                          setLocationFilterOpen(false);
                                        }}
                                      >
                                        All locations
                                      </CommandItem>
                                    )}
                                    {filteredLocationOptions.map((option) => (
                                      <CommandItem
                                        key={option.id}
                                        value={option.label}
                                        onSelect={() => {
                                          if (isVariantFilterPending) return;
                                          setVariantLocationFilter(option.id);
                                          setLocationFilterOpen(false);
                                        }}
                                      >
                                        {option.label}
                                      </CommandItem>
                                    ))}
                                  </CommandList>
                                </Command>
                              </PopoverContent>
                            </Popover>
                            {!locationItemsQuery.isLoading &&
                              isLocationFilterEnabled &&
                              !isVariantFilterPending &&
                              filteredLocationOptions.length === 0 && (
                                <p className="text-[11px] text-muted-foreground">
                                  No locations found.
                                </p>
                              )}
                          </div>
                        </div>
                      )}
                      {isDivisionScope && (
                        <div className="mt-3 space-y-1.5">
                          <Label className="text-[11px] font-semibold">Location</Label>
                          <Popover
                            open={locationFilterOpen}
                            onOpenChange={(nextOpen) => {
                              setLocationFilterOpen(nextOpen);
                              if (!nextOpen) setLocationFilterSearch('');
                            }}
                          >
                            <PopoverTrigger asChild>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 w-full justify-between text-xs"
                                disabled={isVariantFilterPending}
                              >
                                {isVariantFilterPending ? (
                                  <span className="flex items-center gap-2 text-muted-foreground">
                                    <Loader2 className="size-3 animate-spin" />
                                    Loading locations...
                                  </span>
                                ) : (
                                  <span className="min-w-0 truncate">{selectedLocationLabel}</span>
                                )}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent
                              align="start"
                              className="w-[260px] p-2"
                            >
                              <Command shouldFilter={false}>
                                <CommandInput
                                  placeholder="Search locations..."
                                  value={locationFilterSearch}
                                  onValueChange={setLocationFilterSearch}
                                />
                                <CommandList className="max-h-60">
                                  <CommandEmpty>
                                    {locationItemsQuery.isLoading
                                      ? 'Loading...'
                                      : 'No matching locations.'}
                                  </CommandEmpty>
                                  {!locationFilterSearch.trim() && (
                                    <CommandItem
                                      value="all"
                                      onSelect={() => {
                                        if (isVariantFilterPending) return;
                                        setVariantLocationFilter(VARIANT_FILTER_ALL);
                                        setLocationFilterOpen(false);
                                      }}
                                    >
                                      All locations
                                    </CommandItem>
                                  )}
                                  {filteredLocationOptions.map((option) => (
                                    <CommandItem
                                      key={option.id}
                                      value={option.label}
                                      onSelect={() => {
                                        if (isVariantFilterPending) return;
                                        setVariantLocationFilter(option.id);
                                        setLocationFilterOpen(false);
                                      }}
                                    >
                                      {option.label}
                                    </CommandItem>
                                  ))}
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                          {!locationItemsQuery.isLoading &&
                            filteredLocationOptions.length === 0 && (
                              <p className="text-[11px] text-muted-foreground">
                                No locations found.
                              </p>
                            )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex-1 overflow-auto px-5 py-4">
                  <div className="space-y-3">
                    {variantsQuery.isLoading && (
                      <p className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="size-3 animate-spin" />
                        Loading variants...
                      </p>
                    )}
                    {!variantsQuery.isLoading && visibleVariants.length === 0 && (
                      <p className="text-xs text-muted-foreground">No variants available.</p>
                    )}
                    {visibleVariants.length > 0 && (
                      <div className="overflow-hidden rounded-md border border-border/70 bg-background">
                        <div className="divide-y divide-border/70">
                          <button
                            type="button"
                            className="flex w-full items-start gap-3 rounded-md border border-dashed border-border/70 bg-muted/30 px-4 py-3 text-left text-sm transition-colors hover:border-primary/40 hover:bg-primary/10"
                            onClick={() => {
                              handleVariantChange('');
                            }}
                            disabled={variantsQuery.isLoading}
                          >
                            <span className="mt-1 inline-flex size-6 items-center justify-center rounded-full border border-border/70 bg-background text-xs font-semibold text-muted-foreground">
                              -
                            </span>
                            <span className="min-w-0">
                              <span className="block font-medium text-foreground">
                                No selection
                              </span>
                              <span className="mt-1 block text-xs text-muted-foreground">
                                Clear the current variant for this block.
                              </span>
                            </span>
                          </button>
                          {filteredVariantItems.map((variant) => {
                            const variantId = variant.meta?.ZUID ?? '';
                            const label = resolveVariantLabel(variant);
                            const image =
                              resolveOgImageUrl(variant, mediaPreviewMap) ??
                              blockModel?.obj.previewImage ??
                              currentElement?.obj.previewImage ??
                              RELATION_PLACEHOLDER_IMAGE;
                            const isSelected = activeVariantZuid === variantId;
                            const updatedAt = formatDateTime(resolveItemUpdatedAt(variant));
                            const createdBy = resolveItemCreatedBy(variant);
                            const createdByLabel = createdBy
                              ? (creatorNameMap[createdBy] ?? 'Loading...')
                              : '';
                            const divisionLabel = formatScopeLabels(
                              getVariantScopeValues(variant, 'division'),
                              divisionLabelMap
                            );
                            const locationLabel = formatScopeLabels(
                              getVariantScopeValues(variant, 'location'),
                              locationLabelMap
                            );
                            const territoryLabel = formatScopeLabels(
                              getVariantScopeValues(variant, 'territory'),
                              emptyLabelMap
                            );
                            const showTerritoryLabel =
                              Boolean(territoryLabel) && !divisionLabel && !locationLabel;
                            const showPropertyMeta = Boolean(
                              divisionLabel || locationLabel || showTerritoryLabel
                            );
                            return (
                              <button
                                key={variantId}
                                type="button"
                                className={cn(
                                  'flex w-full items-start gap-3 border border-transparent px-4 py-3 text-sm text-left transition-colors hover:border-primary/40 hover:bg-primary/10 cursor-pointer',
                                  isSelected && 'border-primary/45 bg-primary/10'
                                )}
                                onClick={() => {
                                  handleVariantChange(variantId, {
                                    variantVersion: resolveItemVersion(variant),
                                    variantData: variant
                                  });
                                }}
                                disabled={variantsQuery.isLoading}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  readOnly
                                  className="mt-1 size-4 rounded border-border/70 text-primary"
                                  aria-label={isSelected ? 'Selected' : 'Not selected'}
                                />
                                <img
                                  src={image}
                                  alt={label}
                                  className="size-10 shrink-0 rounded-md object-cover aspect-square"
                                  loading="lazy"
                                />
                                <div className="min-w-0">
                                  <p className="break-words whitespace-normal leading-snug">
                                    {label}
                                  </p>
                                  {showPropertyMeta && (
                                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                                      {showTerritoryLabel && (
                                        <span>Territory: {territoryLabel}</span>
                                      )}
                                      {divisionLabel && <span>Division: {divisionLabel}</span>}
                                      {locationLabel && <span>Location: {locationLabel}</span>}
                                    </p>
                                  )}
                                  {(updatedAt || createdBy) && (
                                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                      {updatedAt && <span>Updated {updatedAt}</span>}
                                      {createdBy && <span>Created by {createdByLabel}</span>}
                                    </p>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {visibleVariants.length > 0 && filteredVariantItems.length === 0 && (
                      <p className="text-xs text-muted-foreground">No results match your filter.</p>
                    )}
                  </div>
                </div>
                <div className="border-t border-border/70 px-5 py-4">
                  <div className="flex items-center justify-end">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setVariantDialogOpen(false)}
                    >
                      Done
                    </Button>
                  </div>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
        <Dialog
          open={createVariantOpen}
          onOpenChange={(nextOpen) => {
            setCreateVariantOpen(nextOpen);
            if (!nextOpen) setCreateVariantError(null);
          }}
        >
          <DialogContent className="max-w-4xl">
            <DialogHeader>
              <DialogTitle>Create Variant</DialogTitle>
              <DialogDescription>
                Give your new variant a name and preview the current block content.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-4">
              <form
                className="space-y-3 max-w-md"
                onSubmit={(event) => {
                  event.preventDefault();
                  handleCreateVariant();
                }}
              >
                <div className="space-y-2">
                  <Label className="text-xs font-semibold">Variant name</Label>
                  <Input
                    value={newVariantName}
                    onChange={(event) => setNewVariantName(event.target.value)}
                    placeholder="Variant name"
                    autoFocus
                    disabled={!modelZuid || isCreatingVariant}
                  />
                </div>
                {createVariantError && <p className="text-xs text-red-600">{createVariantError}</p>}
                {!modelZuid && (
                  <p className="text-xs text-muted-foreground">
                    Select a block model to create a variant.
                  </p>
                )}
                <div className="flex items-center justify-between pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCreateVariantOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!modelZuid || isCreatingVariant}
                  >
                    {isCreatingVariant ? 'Creating...' : 'Create variant'}
                  </Button>
                </div>
              </form>
            </div>
          </DialogContent>
        </Dialog>
        <Dialog
          open={publishConfirmOpen}
          onOpenChange={(nextOpen) => {
            if (isPublishingVariant && !nextOpen) return;
            setPublishConfirmOpen(nextOpen);
            if (!nextOpen) {
              setPublishError(null);
            }
          }}
        >
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Publish Variant</DialogTitle>
              <DialogDescription>
                Publish {publishVariantLabel} v{selectedVariantVersion ?? '?'}
              </DialogDescription>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">
              This will immediately make this variant version visible across your platforms.
            </p>
            {publishError && <p className="text-xs text-red-600">{publishError}</p>}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPublishConfirmOpen(false)}
                disabled={isPublishingVariant}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="bg-emerald-600 text-white hover:bg-emerald-700"
                onClick={() => {
                  setPublishError(null);
                  publishVariantMutation.mutate();
                }}
                disabled={!canPublishSelectedVariant || isPublishingVariant}
              >
                {isPublishingVariant ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Publishing...
                  </>
                ) : (
                  <>
                    <CloudUpload className="size-4" />
                    Publish Variant
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PropertiesSection>

      {shouldShowFieldsSection && (
        <PropertiesSection title="Fields">
          {fieldsQuery.isLoading && (
            <p className="text-xs text-muted-foreground">Loading fields...</p>
          )}
          {!fieldsQuery.isLoading && fields.length === 0 && (
            <p className="text-xs text-muted-foreground">No fields available for this block.</p>
          )}
          {!fieldsQuery.isLoading && fields.length > 0 && (
            <div
              className="space-y-3"
              aria-busy={isFieldsBusy}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 px-3 py-2 text-[11px] font-semibold text-muted-foreground">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="uppercase tracking-[0.2em]">
                    {filteredFieldDescriptors.length} of {fieldDescriptors.length} Fields
                  </span>
                  {requiredFieldCount > 0 && (
                    <span className="rounded-full border border-border/70 bg-background/70 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em]">
                      {requiredFieldCount} Required
                    </span>
                  )}
                  {hasMissingRequired && (
                    <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-red-600">
                      {missingRequiredCount} Missing
                    </span>
                  )}
                  {hasFieldChanges && !isStarterLayoutFieldsLocked && (
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-amber-700">
                      Unsaved
                    </span>
                  )}
                </div>
                <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-2">
                  <Input
                    value={fieldSearch}
                    onChange={(event) => setFieldSearch(event.target.value)}
                    placeholder="Search fields..."
                    className="h-9 w-full bg-background/70 text-xs"
                    disabled={isStarterLayoutFieldsLocked}
                  />
                  <Select
                    value={fieldFilter}
                    onValueChange={(value) => setFieldFilter(value || FIELD_FILTER_ALL)}
                    disabled={isStarterLayoutFieldsLocked}
                  >
                    <SelectTrigger className="h-9 w-full text-xs">
                      <SelectValue placeholder="Filter" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={FIELD_FILTER_ALL}>All fields</SelectItem>
                      <SelectItem value={FIELD_FILTER_REQUIRED}>Required</SelectItem>
                      <SelectItem value={FIELD_FILTER_MISSING}>Missing Required</SelectItem>
                      <SelectItem value={FIELD_FILTER_CHANGED}>Unsaved</SelectItem>
                      <SelectItem value={FIELD_FILTER_RELATIONAL}>Relations</SelectItem>
                      <SelectItem value={FIELD_FILTER_INTERNAL_LINK}>Internal Links</SelectItem>
                      <SelectItem value={FIELD_FILTER_EXTERNAL_LINK}>External Links</SelectItem>
                      <SelectItem value={FIELD_FILTER_MEDIA}>Media</SelectItem>
                      {fieldTypeFilters.map((type) => (
                        <SelectItem
                          key={type}
                          value={type}
                        >
                          {formatFieldTypeLabel(type)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {isFieldsBusy && (
                <div className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-muted/40 px-3 py-1 text-[11px] font-semibold text-muted-foreground">
                  <Loader2 className="size-3 animate-spin" />
                  Updating preview...
                </div>
              )}
              {filteredFieldDescriptors.length === 0 && (
                <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-3 text-xs text-muted-foreground">
                  No fields match your filters.
                </div>
              )}
              {propertyFieldDescriptors.length > 0 && (
                <div className="space-y-2 rounded-xl border border-border/70 bg-muted/40 p-3">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <button
                      type="button"
                      className="flex items-center gap-2 font-semibold uppercase tracking-wide text-primary/80 transition-colors hover:text-primary"
                      onClick={() => setPropertyFieldsOpen((prev) => !prev)}
                      aria-expanded={propertyFieldsOpen}
                    >
                      <ChevronDown
                        className={cn(
                          'size-3 transition-transform',
                          propertyFieldsOpen ? 'rotate-0' : '-rotate-90'
                        )}
                      />
                      Property Fields
                    </button>
                    <span>{propertyFieldDescriptors.length}</span>
                  </div>
                  {propertyFieldsOpen && (
                    <div className="space-y-2">
                      {propertyFieldDescriptors.map((descriptor) => (
                        <div
                          key={descriptor.id}
                          className="opacity-70"
                        >
                          <BlockFieldRow
                            descriptor={descriptor}
                            value={
                              fieldValues[descriptor.keyText] ?? (descriptor.isRelational ? [] : '')
                            }
                            initialValue={
                              initialFieldValues[descriptor.keyText] ??
                              (descriptor.isRelational ? [] : '')
                            }
                            onChange={handleFieldChange}
                            onOpenMedia={openMediaPicker}
                            instanceZuid={currentInstance?.zuid}
                            mediaPreviewMap={mediaPreviewMap}
                            disabled={
                              isFieldsBusy ||
                              isStarterLayoutFieldsLocked ||
                              lockedRelationalFieldKeys.has(descriptor.keyText) ||
                              isPropertyModelZuid(descriptor.relationalModelZuid)
                            }
                            errorMessage={fieldValidationErrors[descriptor.keyText]}
                            selectedProperty={selectedProperty}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {nonPropertyFieldDescriptors.map((descriptor) => (
                <BlockFieldRow
                  key={descriptor.id}
                  descriptor={descriptor}
                  value={fieldValues[descriptor.keyText] ?? (descriptor.isRelational ? [] : '')}
                  initialValue={
                    initialFieldValues[descriptor.keyText] ?? (descriptor.isRelational ? [] : '')
                  }
                  onChange={handleFieldChange}
                  onOpenMedia={openMediaPicker}
                  instanceZuid={currentInstance?.zuid}
                  mediaPreviewMap={mediaPreviewMap}
                  disabled={
                    isFieldsBusy ||
                    isStarterLayoutFieldsLocked ||
                    lockedRelationalFieldKeys.has(descriptor.keyText) ||
                    isPropertyModelZuid(descriptor.relationalModelZuid)
                  }
                  errorMessage={fieldValidationErrors[descriptor.keyText]}
                  selectedProperty={selectedProperty}
                />
              ))}
              <div className="sticky bottom-0 z-10 rounded-xl border border-border/70 bg-background/95 px-3 py-3 shadow-[0_16px_30px_rgba(15,23,42,0.08)] backdrop-blur">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-muted-foreground">{saveStatusLabel}</p>
                    {hasMissingRequired && (
                      <p className="text-[11px] text-red-600">
                        Fill {missingRequiredCount} required field
                        {missingRequiredCount === 1 ? '' : 's'} to save.
                      </p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    className="gap-2 shrink-0"
                    onClick={handleSaveFields}
                    disabled={
                      !selectedVariant ||
                      !hasFieldChanges ||
                      isFieldsBusy ||
                      hasValidationErrors ||
                      isStarterLayoutFieldsLocked
                    }
                  >
                    <Save className="size-4" />
                    {isStarterLayoutFieldsLocked
                      ? 'Read-only'
                      : isFieldsBusy
                        ? 'Updating...'
                        : 'Save fields'}
                  </Button>
                </div>
                {fieldSaveError && <p className="mt-2 text-xs text-red-600">{fieldSaveError}</p>}
              </div>
            </div>
          )}
        </PropertiesSection>
      )}

      {isMobile ? (
        <Sheet
          open={mediaOpen}
          onOpenChange={handleMediaOpenChange}
        >
          <SheetContent
            side="bottom"
            className="h-[90vh] rounded-t-2xl border border-border/70 bg-background/95 p-0 overflow-y-auto"
          >
            {mediaLibraryContent}
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog
          open={mediaOpen}
          onOpenChange={handleMediaOpenChange}
        >
          <DialogContent className="max-w-3xl sm:max-w-3xl max-h-[85vh] overflow-hidden p-0">
            {mediaLibraryContent}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );

  if (mode === 'panel') {
    return <>{panelContent}</>;
  }

  const canvasContent = (
    <div
      className="relative canvas-control-group"
      onPointerDown={(event) => {
        if (!showSheet) return;
        const shouldIgnore = shouldIgnoreDragStart(event.target);
        ignoreClickRef.current = shouldIgnore;
        if (shouldIgnore) return;
        pointerDownRef.current = { x: event.clientX, y: event.clientY };
        movedRef.current = false;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (!showSheet) return;
        if (ignoreClickRef.current) return;
        if (!pointerDownRef.current || movedRef.current) return;
        const dx = event.clientX - pointerDownRef.current.x;
        const dy = event.clientY - pointerDownRef.current.y;
        if (Math.hypot(dx, dy) > 6) {
          movedRef.current = true;
        }
      }}
      onPointerUp={(event) => {
        if (!showSheet) return;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
        if (ignoreClickRef.current) {
          pointerDownRef.current = null;
          movedRef.current = false;
          ignoreClickRef.current = false;
          return;
        }
        if (!movedRef.current) {
          setOpen(true);
        }
        pointerDownRef.current = null;
        movedRef.current = false;
        ignoreClickRef.current = false;
      }}
      onPointerCancel={(event) => {
        if (!showSheet) return;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
        pointerDownRef.current = null;
        movedRef.current = false;
        ignoreClickRef.current = false;
      }}
    >
      <div className="relative">
        {children}
        {showLoadingIndicator && (
          <div className="pointer-events-none absolute inset-0 z-10 rounded-xl bg-gradient-to-b from-background/20 via-background/60 to-background/20 opacity-80 animate-pulse" />
        )}
        {showDraftOverlay && (
          <div className="pointer-events-none absolute left-3 top-3 z-20 inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/90 px-2.5 py-1 text-[10px] font-semibold text-muted-foreground shadow-sm backdrop-blur">
            Draft changes
          </div>
        )}
        {showStaleIndicator && (
          <div className="pointer-events-none absolute left-3 top-10 z-20 inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/90 px-2.5 py-1 text-[10px] font-semibold text-muted-foreground shadow-sm backdrop-blur">
            <Loader2 className="size-3 animate-spin" />
            Preview out of date
          </div>
        )}
        {showLoadingIndicator && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/90 px-3 py-1.5 text-[10px] font-semibold text-muted-foreground shadow-sm backdrop-blur">
              <Loader2 className="size-3 animate-spin" />
              Updating preview
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (!showSheet) {
    return canvasContent;
  }

  return (
    <Sheet
      open={open}
      onOpenChange={setOpen}
      modal={isMobile}
    >
      {canvasContent}
      <SheetContent
        side="right"
        className={sheetPanelClass}
      >
        {panelContent}
      </SheetContent>
    </Sheet>
  );
}
