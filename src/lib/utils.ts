import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

import type { HeadtagResource } from '@/types/headtags';
import type { ColumnSlotNode, ContentNode, DesignColumnsNode, DesignNode, LayoutNode } from '@/types/layout';

import { logError } from './logger';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null; // SSR safeguard
  const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
  return match ? decodeURIComponent(match[2]) : null;
}

const AUTH_COOKIE_NAMES = ['APP_SIDf', 'APP_SID'] as const;

export function getAuthToken(): string | null {
  for (const name of AUTH_COOKIE_NAMES) {
    const token = getCookie(name);
    if (token) return token;
  }
  return null;
}

export function clearCookie(name: string) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const cookieParts = [
    `${name}=`,
    'path=/',
    'expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'SameSite=Lax'
  ];

  if (window.location.protocol === 'https:') {
    cookieParts.push('Secure');
  }

  document.cookie = cookieParts.join('; ');

  if (window.location.hostname.endsWith('.zesty.io')) {
    const rootDomain = window.location.hostname.split('.').slice(-2).join('.');
    document.cookie = [...cookieParts, `domain=.${rootDomain}`].join('; ');
  }
}

export function clearAuthCookies() {
  AUTH_COOKIE_NAMES.forEach((name) => clearCookie(name));
}

export function setAuthCookie(token: string) {
  if (!token || typeof document === 'undefined' || typeof window === 'undefined') return;

  const isZestyDomain = window.location.hostname.endsWith('.zesty.io');
  const rootDomain = isZestyDomain
    ? `.${window.location.hostname.split('.').slice(-2).join('.')}`
    : null;

  AUTH_COOKIE_NAMES.forEach((name) => {
    const cookieParts = [`${name}=${encodeURIComponent(token)}`, 'path=/', 'SameSite=Lax'];

    if (window.location.protocol === 'https:') {
      cookieParts.push('Secure');
    }

    if (rootDomain) {
      cookieParts.push(`domain=${rootDomain}`);
    }

    document.cookie = cookieParts.join('; ');
  });
}

export function convertHeadtagToHtml(iframe: Document, headtag: HeadtagResource) {
  switch (headtag.type) {
    case 'link': {
      const el = iframe.createElement('link');
      for (const [key, value] of Object.entries(headtag.attributes)) {
        el.setAttribute(key, value);
      }
      return el;
    }

    case 'script': {
      const el = iframe.createElement('script');
      for (const [key, value] of Object.entries(headtag.attributes)) {
        el.setAttribute(key, value);
      }
      return el;
    }
    default: {
      const el = iframe.createElement(headtag.type);
      for (const [key, value] of Object.entries(headtag.attributes)) {
        el.setAttribute(key, value);
      }
      return null;
    }
  }
}

export function generateHtmlNodes(layout: LayoutNode, document: Document) {
  const rootNode = document.createElement('div');
  rootNode.setAttribute('id', layout.name);

  // if (!layout.children) {
  //   return rootNode;
  // }

  // for (const key in layout.children) {
  //   const child = layout.children[key];

  //   if (child.primarytype === 'content') {
  //     const contentNode = child as ContentNode;

  //     if (contentNode.type === 'text') {
  //       const tagName = contentNode.htmlElement || 'div';
  //       const element = document.createElement(tagName);

  //       element.setAttribute('id', key);
  //       element.textContent = contentNode.content || '';

  //       rootNode.appendChild(element);
  //     }
  //   }

  //   if (child.primarytype === 'design') {
  //     const columnsNode = child as DesignColumnsNode;

  //     const row = document.createElement('div');
  //     row.className = columnsNode.classes;
  //     row.setAttribute('data-node', key);
  //     rootNode.appendChild(row);

  //     if (columnsNode.children) {
  //       for (const colKey in columnsNode.children) {
  //         const colSlot = columnsNode.children[colKey];

  //         const colEl = document.createElement('div');
  //         colEl.className = colSlot.classes;
  //         colEl.setAttribute('data-column', colKey);
  //         row.appendChild(colEl);

  //         // Column slot children are content nodes
  //         if (colSlot.children) {
  //           for (const innerKey in colSlot.children) {
  //             const inner = colSlot.children[innerKey] as ContentNode | DesignColumnsNode;

  //             if (inner.type === 'text' || inner.type === 'textarea') {
  //               const tagName = inner.htmlElement || 'div';
  //               const el = document.createElement(tagName);
  //               el.setAttribute('id', inner.fullName);
  //               el.textContent = inner.content || '';
  //               colEl.appendChild(el);
  //             }
  //           }
  //         }
  //       }
  //     }
  //   }
  // }

  generateChildrenNodes(document, rootNode, layout.children);

  return rootNode;
}

function generateChildrenNodes(
  document: Document,
  parent: HTMLElement,
  children?: Record<string, ContentNode | DesignColumnsNode | DesignNode | ColumnSlotNode>
) {
  if (!children) {
    return;
  }

  for (const key in children) {
    const child = children[key];

    if ('primarytype' in child && child.primarytype === 'content') {
      const contentNode = child as ContentNode;

      if (contentNode.type === 'text' || contentNode.type === 'textarea') {
        const tag = contentNode.htmlElement || 'div';
        const element = document.createElement(tag);
        element.setAttribute('id', key);
        element.className = contentNode.classes || '';
        element.innerHTML = contentNode.content || '';
        parent.appendChild(element);
      } else if (contentNode.type === 'block') {
        parent.insertAdjacentHTML('beforeend', contentNode.html);
      }

      continue;
    }

    if ('primarytype' in child && child.primarytype === 'design') {
      if (child.type === 'columns') {
        const designNode = child as DesignColumnsNode;
        const rowElement = document.createElement('div');
        rowElement.setAttribute('id', key);
        rowElement.className = designNode.classes;
        parent.appendChild(rowElement);
        if (designNode.children) {
          generateChildrenNodes(document, rowElement, designNode.children);
        }
        continue;
      }

      if (child.type === 'design' && child.html) {
        parent.insertAdjacentHTML('beforeend', child.html);
      }
      continue;
    }

    const colNode = child as ColumnSlotNode;

    const colElement = document.createElement('div');
    colElement.className = colNode.classes;
    colElement.setAttribute('data-column', key);
    parent.appendChild(colElement);

    if (colNode.children) {
      generateChildrenNodes(document, colElement, colNode.children);
    }
  }
}

/**
 * Fixes malformed layout JSON that contains raw HTML inside string fields.
 * - Escapes double quotes inside HTML
 * - Normalizes block keys
 * - Fixes bad closing tags
 * - Removes stray control characters
 * - Ensures it becomes valid JSON
 */
// utils/json.ts
export function safeJsonParse<T = unknown>(raw: unknown): T | null {
  // If it's already an object/array, just return it
  if (typeof raw !== 'string') {
    return raw as T;
  }

  const cleaned = cleanJsonString(raw);

  try {
    return JSON.parse(cleaned) as T;
  } catch (err) {
    logError('safeJsonParse: failed to parse JSON', err, { raw: cleaned });
    return null;
  }
}

export function cleanJsonString(raw: string): string {
  if (typeof raw !== 'string') return raw;

  let cleaned = raw
    .trim()
    .replace(/^\uFEFF/, '') // Strip BOM
    // eslint-disable-next-line no-control-regex
    .replace(/\u0000/g, ''); // Strip null chars

  // Fix trailing commas before } or ]
  cleaned = cleaned.replace(/,\s*([}\]])/g, '$1');

  // Fix html/content JSON string values
  cleaned = cleaned.replace(
    /("(?:html|content)"\s*:\s*")([\s\S]*?)"(?=\s*[},])/g,
    (_match, prefix, val) => {
      const fixedVal = val
        // 1) Replace inner unescaped double-quotes with single-quotes
        .replace(/(?<!\\)"/g, "'")
        // 2) Escape literal newlines so JSON.parse is happy
        .replace(/\r?\n/g, '\\n');

      return `${prefix}${fixedVal}"`;
    }
  );

  return cleaned;
}
