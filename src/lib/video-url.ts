export type VideoSourceKind = 'video' | 'embed';

export interface ResolvedVideoSource {
  kind: VideoSourceKind;
  src: string;
}

interface BuildVideoHtmlOptions {
  className?: string;
  inlineStyle?: string;
  width?: string;
  controls?: boolean;
}

const normalizeHost = (hostname: string) => hostname.toLowerCase().replace(/^www\./, '');

const isHost = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

const parseUrl = (value: string) => {
  try {
    return new URL(value);
  } catch {
    return null;
  }
};

const sanitizePathToken = (value?: string | null) => {
  if (!value) return '';
  return value.replace(/[^a-zA-Z0-9_-]/g, '');
};

const extractYoutubeId = (url: URL, host: string) => {
  if (isHost(host, 'youtu.be')) {
    const [id] = url.pathname.split('/').filter(Boolean);
    return sanitizePathToken(id);
  }

  if (!isHost(host, 'youtube.com') && !isHost(host, 'youtube-nocookie.com')) {
    return '';
  }

  const segments = url.pathname.split('/').filter(Boolean);
  if (segments[0] === 'watch') return sanitizePathToken(url.searchParams.get('v'));
  if (segments[0] === 'embed') return sanitizePathToken(segments[1]);
  if (segments[0] === 'shorts') return sanitizePathToken(segments[1]);
  if (segments[0] === 'live') return sanitizePathToken(segments[1]);

  return sanitizePathToken(url.searchParams.get('v'));
};

const extractVimeoId = (url: URL, host: string) => {
  if (!isHost(host, 'vimeo.com')) return '';
  const segments = url.pathname.split('/').filter(Boolean);
  for (let index = segments.length - 1; index >= 0; index -= 1) {
    const token = segments[index];
    if (/^\d+$/.test(token)) return token;
  }
  return '';
};

const extractDailymotionId = (url: URL, host: string) => {
  if (isHost(host, 'dai.ly')) {
    const [id] = url.pathname.split('/').filter(Boolean);
    return sanitizePathToken(id);
  }

  if (!isHost(host, 'dailymotion.com')) return '';
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments[0] === 'video') return sanitizePathToken(segments[1]);
  return '';
};

const extractLoomId = (url: URL, host: string) => {
  if (!isHost(host, 'loom.com')) return '';
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments[0] === 'share') return sanitizePathToken(segments[1]);
  if (segments[0] === 'embed') return sanitizePathToken(segments[1]);
  return '';
};

export const resolveVideoSource = (rawUrl: string): ResolvedVideoSource | null => {
  const url = rawUrl.trim();
  if (!url) return null;

  // Preserve template bindings that resolve at render time.
  if (url.includes('{{')) {
    return { kind: 'video', src: url };
  }

  const parsed = parseUrl(url);
  if (!parsed) {
    return { kind: 'video', src: url };
  }

  const host = normalizeHost(parsed.hostname);

  const youtubeId = extractYoutubeId(parsed, host);
  if (youtubeId) {
    return { kind: 'embed', src: `https://www.youtube.com/embed/${youtubeId}` };
  }

  const vimeoId = extractVimeoId(parsed, host);
  if (vimeoId) {
    return { kind: 'embed', src: `https://player.vimeo.com/video/${vimeoId}` };
  }

  const dailymotionId = extractDailymotionId(parsed, host);
  if (dailymotionId) {
    return { kind: 'embed', src: `https://www.dailymotion.com/embed/video/${dailymotionId}` };
  }

  const loomId = extractLoomId(parsed, host);
  if (loomId) {
    return { kind: 'embed', src: `https://www.loom.com/embed/${loomId}` };
  }

  return { kind: 'video', src: url };
};

export const buildVideoHtml = (rawUrl: string, options: BuildVideoHtmlOptions = {}) => {
  const resolved = resolveVideoSource(rawUrl);
  if (!resolved) return '';

  const classAttr = options.className ? ` class="${options.className}"` : '';
  const styleAttr = options.inlineStyle ? ` style="${options.inlineStyle}"` : '';
  const widthAttr = options.width ? ` width="${options.width}"` : '';

  if (resolved.kind === 'embed') {
    return `<iframe src="${resolved.src}"${widthAttr}${classAttr}${styleAttr} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`;
  }

  const controlsAttr = options.controls === false ? '' : ' controls';
  return `<video src="${resolved.src}"${widthAttr}${controlsAttr}${classAttr}${styleAttr}></video>`;
};
