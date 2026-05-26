type OgImageRequest = {
  id: number;
  html: string;
};

type OgImageResponse = {
  id: number;
  ogImage: string;
};

const extractOgImageFromHtml = (html: string) => {
  if (!html) return '';
  const metaTagRegexes = [
    /<meta[^>]+property=["']og:image["'][^>]*>/i,
    /<meta[^>]+name=["']og:image["'][^>]*>/i,
    /<meta[^>]+property=["']og:image:url["'][^>]*>/i,
    /<meta[^>]+name=["']og:image:url["'][^>]*>/i
  ];
  for (const regex of metaTagRegexes) {
    const match = html.match(regex);
    if (!match) continue;
    const tag = match[0];
    const contentMatch = tag.match(/content=["']([^"']+)["']/i);
    if (contentMatch?.[1]) return contentMatch[1];
  }
  return '';
};

const worker = self as unknown as Worker;

worker.onmessage = (event: MessageEvent<OgImageRequest>) => {
  const { id, html } = event.data ?? { id: 0, html: '' };
  const ogImage = extractOgImageFromHtml(html || '');
  const response: OgImageResponse = { id, ogImage };
  worker.postMessage(response);
};
