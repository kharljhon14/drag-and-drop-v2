import { hasParsley } from '@/lib/content-html';

export interface ParsleyBinding {
  model: string;
  field: string;
  modifier?: 'getImage' | 'escapeForJs';
  raw: string;
}

const BINDING_REGEX =
  /\{\{\s*([A-Za-z0-9_]+)(?:\s*\.\s*first\(\))?\s*\.\s*([A-Za-z0-9_]+)(?:\s*\.\s*(getImage|escapeForJs)\(\))?\s*\}\}/;
const GENERIC_BINDING_REGEX = /\{\{[\s\S]*?\}\}/;
const GENERIC_BINDING_REGEX_GLOBAL = /\{\{[\s\S]*?\}\}/g;

export const hasParsleyBinding = (value?: string) => Boolean(value && hasParsley(value));

export const extractFirstParsleyBinding = (value?: string) => {
  if (!value || !hasParsley(value)) return '';
  return value.match(GENERIC_BINDING_REGEX)?.[0] ?? '';
};

export const extractParsleyBindings = (value?: string) => {
  if (!value || !hasParsley(value)) return [] as string[];
  return value.match(GENERIC_BINDING_REGEX_GLOBAL) ?? [];
};

export const stripParsleyBindings = (value?: string) => {
  if (!value) return '';
  const withoutTokens = value.replace(GENERIC_BINDING_REGEX_GLOBAL, '');
  return withoutTokens.startsWith(' ') ? withoutTokens.slice(1) : withoutTokens;
};

export const parseParsleyBinding = (value?: string): ParsleyBinding | null => {
  if (!value || !hasParsley(value)) return null;
  const match = value.match(BINDING_REGEX);
  if (!match) return null;

  const [, model, field, modifier] = match;
  return {
    model,
    field,
    modifier: modifier as ParsleyBinding['modifier'],
    raw: match[0]
  };
};

interface BuildParsleyBindingOptions {
  modelName: string;
  fieldName: string;
  isCurrentModel?: boolean;
  useImageHelper?: boolean;
}

export const buildParsleyBinding = ({
  modelName,
  fieldName,
  isCurrentModel,
  useImageHelper
}: BuildParsleyBindingOptions) => {
  const modelToken = isCurrentModel ? 'this' : modelName;
  const modelAccess = isCurrentModel ? modelToken : `${modelToken}.first()`;
  const suffix = useImageHelper ? '.getImage()' : '';
  return `{{${modelAccess}.${fieldName}${suffix}}}`;
};
