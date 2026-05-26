export const rewriteCssUrls = (cssText: string, baseUrl?: string) => {
  if (!baseUrl) return cssText;
  return cssText.replace(/url\(([^)]+)\)/gi, (match, raw) => {
    const cleaned = raw.trim().replace(/^['"]|['"]$/g, '');
    if (!cleaned) return match;
    if (
      cleaned.startsWith('data:') ||
      cleaned.startsWith('blob:') ||
      cleaned.startsWith('#') ||
      cleaned.startsWith('http://') ||
      cleaned.startsWith('https://') ||
      cleaned.startsWith('//')
    ) {
      return match;
    }
    try {
      const absolute = new URL(cleaned, baseUrl).toString();
      return `url("${absolute}")`;
    } catch {
      return match;
    }
  });
};

export const resolveCssImports = async (
  cssText: string,
  baseUrl: string | undefined,
  signal: AbortSignal,
  seen: Set<string>,
  depth = 0
): Promise<string> => {
  if (depth > 4 || !cssText.includes('@import')) {
    return rewriteCssUrls(cssText, baseUrl);
  }

  const importRegex = /@import\s+(?:url\()?['"]?([^'")\s]+)['"]?\)?(?:\s+[^;]+)?\s*;?/gi;
  let lastIndex = 0;
  let result = '';
  let match = importRegex.exec(cssText);

  while (match) {
    result += cssText.slice(lastIndex, match.index);
    lastIndex = importRegex.lastIndex;

    const rawUrl = match[1];
    if (!rawUrl) {
      match = importRegex.exec(cssText);
      continue;
    }

    let resolvedUrl = rawUrl;
    if (baseUrl) {
      try {
        resolvedUrl = new URL(rawUrl, baseUrl).toString();
      } catch {
        resolvedUrl = rawUrl;
      }
    }

    if (!seen.has(resolvedUrl)) {
      seen.add(resolvedUrl);
      try {
        const response = await fetch(resolvedUrl, { signal });
        if (response.ok) {
          const importedCss = await response.text();
          const resolvedCss = await resolveCssImports(
            importedCss,
            resolvedUrl,
            signal,
            seen,
            depth + 1
          );
          result += resolvedCss;
        }
      } catch {
        // swallow import errors to avoid breaking the rest of the stylesheet
      }
    }

    match = importRegex.exec(cssText);
  }

  result += cssText.slice(lastIndex);
  return rewriteCssUrls(result, baseUrl);
};

export const sanitizeCssText = (cssText: string) =>
  cssText.replace(/@charset\s+[^;]+;/gi, '').replace(/@import\s+[^;]+;/gi, '');
