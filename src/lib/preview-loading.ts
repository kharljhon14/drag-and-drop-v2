export const PREVIEW_LOADING_LABEL = 'Loading preview...';
export const PREVIEW_LOADING_HEIGHT_CLASS = 'h-24';
export const PREVIEW_LOADING_WRAPPER_CLASS =
  'flex h-24 w-full items-center justify-center rounded-lg border border-border/70 bg-background/70';
export const PREVIEW_LOADING_CONTENT_CLASS =
  'inline-flex items-center gap-2 text-xs font-medium text-muted-foreground';
export const PREVIEW_LOADING_SPINNER_CLASS =
  'inline-block h-4 w-4 rounded-full border-2 border-muted/60 border-t-muted-foreground animate-spin';
export const PREVIEW_LOADING_CENTERED_CLASS =
  `${PREVIEW_LOADING_WRAPPER_CLASS} ${PREVIEW_LOADING_CONTENT_CLASS}`;

export const PREVIEW_LOADING_HTML = `
  <div class="${PREVIEW_LOADING_WRAPPER_CLASS}">
    <span class="${PREVIEW_LOADING_CONTENT_CLASS}">
      <span class="${PREVIEW_LOADING_SPINNER_CLASS}"></span>
      ${PREVIEW_LOADING_LABEL}
    </span>
  </div>
`.trim();
