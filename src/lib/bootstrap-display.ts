import type { CanvasViewport } from '@/hooks/use-toggle-canvas-screen';

type Breakpoint = 'base' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl';
type DisplayValue =
  | 'none'
  | 'inline'
  | 'inline-block'
  | 'block'
  | 'grid'
  | 'inline-grid'
  | 'table'
  | 'table-row'
  | 'table-cell'
  | 'flex'
  | 'inline-flex';

const BREAKPOINT_MIN_WIDTH: Record<Exclude<Breakpoint, 'base'>, number> = {
  sm: 576,
  md: 768,
  lg: 992,
  xl: 1200,
  xxl: 1400
};

const RESPONSIVE_BREAKPOINT_ORDER: Array<Exclude<Breakpoint, 'base'>> = [
  'sm',
  'md',
  'lg',
  'xl',
  'xxl'
];

const DISPLAY_VALUES = new Set<DisplayValue>([
  'none',
  'inline',
  'inline-block',
  'block',
  'grid',
  'inline-grid',
  'table',
  'table-row',
  'table-cell',
  'flex',
  'inline-flex'
]);

const BREAKPOINT_SET = new Set<Exclude<Breakpoint, 'base'>>(['sm', 'md', 'lg', 'xl', 'xxl']);

const normalizeToken = (rawToken: string) =>
  rawToken
    .trim()
    .replace(/^class\s*=\s*['"]?/i, '')
    .replace(/^['".]+|['";.>]+$/g, '')
    .toLowerCase();

const splitTokens = (className?: string) =>
  String(className ?? '')
    .split(/[\s,]+/)
    .map((token) => normalizeToken(token))
    .filter(Boolean);

const getViewportWidth = (canvasSize: CanvasViewport) => {
  if (canvasSize === 'mobile') return 430;
  if (canvasSize === 'tablet') return 820;
  return 1440;
};

const parseDisplayToken = (
  token: string
): { breakpoint: Breakpoint; display: DisplayValue } | null => {
  if (!token.startsWith('d-')) return null;
  const segments = token.split('-');
  if (segments.length < 2) return null;

  const maybeBreakpoint = segments[1] as Exclude<Breakpoint, 'base'>;
  if (BREAKPOINT_SET.has(maybeBreakpoint)) {
    const display = segments.slice(2).join('-') as DisplayValue;
    if (!DISPLAY_VALUES.has(display)) return null;
    return { breakpoint: maybeBreakpoint, display };
  }

  const display = segments.slice(1).join('-') as DisplayValue;
  if (!DISPLAY_VALUES.has(display)) return null;
  return { breakpoint: 'base', display };
};

export const extractRootClassNamesFromHtml = (html?: string) => {
  if (!html) return '';

  if (typeof window !== 'undefined' && 'DOMParser' in window) {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      return doc.body.firstElementChild?.getAttribute('class') ?? '';
    } catch {
      // Fall through to regex parsing when the html string is malformed.
    }
  }

  const match = html.match(/<[^>]*\sclass=["']([^"']+)["'][^>]*>/i);
  return match?.[1] ?? '';
};

export const resolveBootstrapDisplayForCanvas = (
  className: string | undefined,
  canvasSize: CanvasViewport
): DisplayValue | undefined => {
  const tokens = splitTokens(className);
  if (tokens.length === 0) return undefined;

  const displayByBreakpoint: Partial<Record<Breakpoint, DisplayValue>> = {};
  tokens.forEach((token) => {
    const parsed = parseDisplayToken(token);
    if (!parsed) return;
    displayByBreakpoint[parsed.breakpoint] = parsed.display;
  });

  const viewportWidth = getViewportWidth(canvasSize);
  let resolved: DisplayValue | undefined = displayByBreakpoint.base;

  RESPONSIVE_BREAKPOINT_ORDER.forEach((breakpoint) => {
    if (viewportWidth < BREAKPOINT_MIN_WIDTH[breakpoint]) return;
    if (displayByBreakpoint[breakpoint]) {
      resolved = displayByBreakpoint[breakpoint];
    }
  });

  return resolved;
};

export const isHiddenByBootstrapDisplayForCanvas = (
  className: string | undefined,
  canvasSize: CanvasViewport
) => resolveBootstrapDisplayForCanvas(className, canvasSize) === 'none';
