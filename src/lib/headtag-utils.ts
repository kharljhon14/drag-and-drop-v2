import { getWebengineHost, getWebengineUrl } from './webengine';

const unique = (values: string[]) => Array.from(new Set(values));
const AUTO_GLOBAL_BLOCK_REGEX = /<!-- zesty-global-headtags:start -->[\s\S]*?<!-- zesty-global-headtags:end -->/g;

export interface HeadTagLike {
  type: string;
  attributes?: Record<string, string>;
  enabled?: boolean;
}

export const stripManagedGlobalHeadTags = (raw?: string) => {
  if (!raw || typeof raw !== 'string') return '';
  return raw.replace(AUTO_GLOBAL_BLOCK_REGEX, '').trim();
};

export const getHeadtagKey = (tag: HeadTagLike) => {
  const type = tag.type?.toLowerCase() ?? '';
  if (type === 'script') {
    const src = tag.attributes?.src ?? '';
    return `script:${src}`;
  }
  if (type === 'link') {
    const rel = tag.attributes?.rel ?? '';
    const href = tag.attributes?.href ?? '';
    return `link:${rel}:${href}`;
  }
  return `${type}:${JSON.stringify(tag.attributes ?? {})}`;
};

export const isHeadtagEnabled = (tag: HeadTagLike) => tag.enabled !== false;

export const filterEnabledHeadtags = (tags: HeadTagLike[]) => tags.filter(isHeadtagEnabled);

export const mergeHeadtags = (primary: HeadTagLike[], secondary: HeadTagLike[]) => {
  const merged: HeadTagLike[] = [];
  const seen = new Set<string>();

  [...primary, ...secondary].forEach((tag) => {
    const key = getHeadtagKey(tag);
    if (!key || seen.has(key)) return;
    seen.add(key);
    merged.push(tag);
  });

  return merged;
};

export const extractHeadtagAssets = (tags: HeadTagLike[]) => {
  const stylesheetUrls: string[] = [];
  const scriptUrls: string[] = [];

  tags.forEach((tag) => {
    if (!isHeadtagEnabled(tag)) return;
    const type = tag.type?.toLowerCase();
    if (type === 'link') {
      const rel = tag.attributes?.rel?.toLowerCase();
      const href = tag.attributes?.href;
      if (rel === 'stylesheet' && href) {
        stylesheetUrls.push(href);
      }
    }

    if (type === 'script') {
      const src = tag.attributes?.src;
      if (src) {
        scriptUrls.push(src);
      }
    }
  });

  return {
    stylesheetUrls: unique(stylesheetUrls),
    scriptUrls: unique(scriptUrls)
  };
};

export const parseHeadTagHtml = (raw?: string) => {
  if (!raw || typeof raw !== 'string') {
    return {
      linkUrls: [] as string[],
      styleBlocks: [] as string[],
      scriptUrls: [] as string[],
      scriptBlocks: [] as string[]
    };
  }

  if (typeof DOMParser === 'undefined') {
    return {
      linkUrls: [] as string[],
      styleBlocks: [] as string[],
      scriptUrls: [] as string[],
      scriptBlocks: [] as string[]
    };
  }

  const doc = new DOMParser().parseFromString(raw, 'text/html');
  const linkUrls = Array.from(doc.querySelectorAll('link[rel="stylesheet"][href]'))
    .map((link) => link.getAttribute('href') ?? '')
    .filter(Boolean);
  const styleBlocks = Array.from(doc.querySelectorAll('style'))
    .map((style) => style.textContent ?? '')
    .filter((value) => value.trim().length > 0);
  const scriptUrls = Array.from(doc.querySelectorAll('script[src]'))
    .map((script) => script.getAttribute('src') ?? '')
    .filter(Boolean);
  const scriptBlocks = Array.from(doc.querySelectorAll('script:not([src])'))
    .map((script) => script.textContent ?? '')
    .filter((value) => value.trim().length > 0);

  return {
    linkUrls: unique(linkUrls),
    styleBlocks,
    scriptUrls: unique(scriptUrls),
    scriptBlocks
  };
};

export const extractCssClasses = (cssText: string) => {
  const classes: string[] = [];
  const regex = /\.([A-Za-z0-9_-]+)(?=[[\s.#:,>{+)]|$)/g;
  let match = regex.exec(cssText);
  while (match) {
    classes.push(match[1]);
    match = regex.exec(cssText);
  }
  return unique(classes);
};

type AssetUrlOptions = {
  randomHash?: string;
  previewKey?: string;
};

const sortSearchParams = (url: URL) => {
  const entries = Array.from(url.searchParams.entries()).sort(([a], [b]) => a.localeCompare(b));
  url.search = '';
  entries.forEach(([key, value]) => url.searchParams.append(key, value));
};

const toAbsoluteUrl = (rawUrl: string, randomHash?: string) => {
  const value = rawUrl.trim();
  if (!value) return '';
  if (/^(data:|blob:|javascript:|mailto:|tel:)/i.test(value)) return value;
  const webengineBase = getWebengineUrl(randomHash, '/');
  try {
    if (webengineBase) {
      return new URL(value, webengineBase).toString();
    }
    return new URL(value).toString();
  } catch {
    return value;
  }
};

export const normalizeAssetUrl = (rawUrl: string, options: AssetUrlOptions = {}) => {
  const resolved = toAbsoluteUrl(rawUrl, options.randomHash);
  if (!resolved) return '';
  if (/^(data:|blob:|javascript:|mailto:|tel:)/i.test(resolved)) return resolved;

  try {
    const parsed = new URL(resolved);
    const webengineHost = getWebengineHost(options.randomHash);
    if (
      options.previewKey
      && webengineHost
      && parsed.host === webengineHost
      && !parsed.searchParams.has('zpw')
    ) {
      parsed.searchParams.set('zpw', options.previewKey);
    }
    parsed.hash = '';
    sortSearchParams(parsed);
    return parsed.toString();
  } catch {
    return resolved;
  }
};

export const normalizeAssetUrls = (urls: string[], options: AssetUrlOptions = {}) =>
  unique(
    urls
      .map((url) => normalizeAssetUrl(url, options))
      .filter(Boolean)
  );
