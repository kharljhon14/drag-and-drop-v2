import { isValidElement } from 'react';

import type { DataElement } from '@/const';
import { buildVideoHtml } from '@/lib/video-url';

const parsleyRegex = /\{\{[^}]+\}\}/;

export const hasParsley = (value?: string) => Boolean(value && parsleyRegex.test(value));

export const sanitizePreviewHtml = (raw?: string) => {
  if (!raw || typeof raw !== 'string') return '';

  if (typeof DOMParser === 'undefined') {
    return raw
      .replace(/<\s*link[^>]*>/gi, '')
      .replace(/<\s*meta[^>]*>/gi, '')
      .replace(/<\s*style[^>]*>[\s\S]*?<\s*\/\s*style\s*>/gi, '')
      .replace(/<\s*script[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
      .replace(/<\s*title[^>]*>[\s\S]*?<\s*\/\s*title\s*>/gi, '');
  }

  const doc = new DOMParser().parseFromString(raw, 'text/html');
  doc.querySelectorAll('link, meta, style, script, title').forEach((node) => node.remove());
  return doc.body?.innerHTML ?? '';
};

const wrap = (tag: string, content: string, className?: string) => {
  const classAttr = className ? ` class="${className}"` : '';
  return `<${tag}${classAttr}>${content}</${tag}>`;
};

const HEADING_TAG_PATTERN = /<\s*(h[1-6])\b/i;

export type HeadingTag = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

export const extractHeadingTag = (html?: string): HeadingTag | null => {
  if (!html) return null;
  const match = html.match(HEADING_TAG_PATTERN);
  const tag = match?.[1]?.toLowerCase();
  return (tag as HeadingTag | undefined) ?? null;
};

const resolveElementHeadingTag = (element: DataElement): HeadingTag | null => {
  const fromHtmlString =
    extractHeadingTag(element.obj.templateHtmlString)
    ?? extractHeadingTag(element.obj.htmlString);
  if (fromHtmlString) return fromHtmlString;

  const htmlNode = element.obj.html;
  if (!isValidElement(htmlNode)) return null;
  if (typeof htmlNode.type !== 'string') return null;
  const tag = htmlNode.type.toLowerCase();
  return /^h[1-6]$/.test(tag) ? (tag as HeadingTag) : null;
};

type BuildElementHtmlMode = 'render' | 'save';

export const buildElementHtml = (element: DataElement, mode: BuildElementHtmlMode = 'render'): string => {
  const content =
    mode === 'save' ? element.obj.templateContent ?? element.obj.content ?? '' : element.obj.content ?? '';
  const htmlString =
    mode === 'save' ? element.obj.templateHtmlString ?? element.obj.htmlString : element.obj.htmlString;

  if (element.type === 'block' && mode === 'save') {
    return content;
  }

  if (htmlString) return htmlString;

  switch (element.type) {
    case 'text':
      return wrap(resolveElementHeadingTag(element) ?? 'h1', content, 'pvlHeader');
    case 'textarea':
      return wrap('p', content);
    case 'wysiwyg_basic':
      return wrap('div', content, 'pvlRichtext');
    case 'image':
      return content ? `<img src="${content}" alt="" width="100%" />` : '';
    case 'video':
      return content ? buildVideoHtml(content) : '';
    case 'embed':
      return content.includes('<') ? content : wrap('div', content);
    case 'block':
      return content;
    default:
      return content;
  }
};
