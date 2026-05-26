import { useEffect, useMemo, useRef, useState } from 'react';

import { useToggleCanvasScreen } from '@/hooks/use-toggle-canvas-screen';
import { cn } from '@/lib/utils';

const MESSAGE_SOURCE = 'block-preview';
const HOST_MESSAGE_SOURCE = 'block-preview-host';
const CONTENT_ROOT_ID = 'isolated-preview-root';
const MAX_AUTO_HEIGHT = 6000;

const buildSrcDoc = (
  html: string,
  frameId: string,
  canvasViewport: 'desktop' | 'tablet' | 'mobile',
  headHtml?: string,
  baseHref?: string,
  bodyEndHtml?: string
) => `<!doctype html>
<html data-canvas-viewport="${canvasViewport}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
      }
      #${CONTENT_ROOT_ID} {
        display: flow-root;
        width: 100%;
      }
    </style>
    ${baseHref ? `<base href="${baseHref}">` : ''}
    ${headHtml ?? ''}
  </head>
  <body data-canvas-viewport="${canvasViewport}">
    <div id="${CONTENT_ROOT_ID}">${html}</div>
    ${bodyEndHtml ?? ''}
    <script>
      (function() {
        const frameId = ${JSON.stringify(frameId)};
        const initialViewport = ${JSON.stringify(canvasViewport)};
        const applyViewport = (viewport) => {
          if (!viewport) return;
          document.documentElement.setAttribute('data-canvas-viewport', viewport);
          document.body.setAttribute('data-canvas-viewport', viewport);
        };
        applyViewport(initialViewport);
        const sendHeight = () => {
          const contentRoot = document.getElementById(${JSON.stringify(CONTENT_ROOT_ID)});
          if (!contentRoot) return;
          const body = document.body;
          const documentElement = document.documentElement;
          const rootRect = contentRoot.getBoundingClientRect();
          const height = Math.max(
            body?.scrollHeight || 0,
            body?.offsetHeight || 0,
            documentElement?.scrollHeight || 0,
            documentElement?.offsetHeight || 0,
            contentRoot.scrollHeight,
            contentRoot.offsetHeight,
            rootRect.height
          );
          window.parent.postMessage({ source: '${MESSAGE_SOURCE}', frameId, height }, '*');
        };
        if ('ResizeObserver' in window) {
          const observer = new ResizeObserver(() => sendHeight());
          observer.observe(document.documentElement);
        }
        window.addEventListener('message', (event) => {
          const data = event && event.data ? event.data : null;
          if (!data || data.source !== '${HOST_MESSAGE_SOURCE}' || data.frameId !== frameId) return;
          if (data.type === 'viewport-change') {
            applyViewport(typeof data.viewport === 'string' ? data.viewport : '');
            sendHeight();
          }
        });
        window.addEventListener('load', sendHeight);
        window.addEventListener('resize', sendHeight);
        setTimeout(sendHeight, 0);
      })();
    </script>
  </body>
</html>`;

interface Props {
  html: string;
  className?: string;
  minHeight?: number;
  headHtml?: string;
  baseHref?: string;
  bodyEndHtml?: string;
}

export default function IsolatedHtmlPreview({
  html,
  className,
  minHeight = 120,
  headHtml,
  baseHref,
  bodyEndHtml
}: Props) {
  const { canvasSize } = useToggleCanvasScreen();
  const frameIdRef = useRef(`block-preview-${Math.random().toString(36).slice(2, 9)}`);
  const frameId = frameIdRef.current;
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [height, setHeight] = useState<number | null>(null);
  const frameRenderKey = `${frameId}-${canvasSize}`;
  const srcDoc = useMemo(
    () => buildSrcDoc(html, frameId, canvasSize, headHtml, baseHref, bodyEndHtml),
    [html, frameId, canvasSize, headHtml, baseHref, bodyEndHtml]
  );

  useEffect(() => {
    setHeight(null);
  }, [html, canvasSize]);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe || typeof ResizeObserver === 'undefined') return;
    let lastWidth = Math.round(iframe.getBoundingClientRect().width);

    const notifyFrame = () => {
      iframe.contentWindow?.postMessage(
        {
          source: HOST_MESSAGE_SOURCE,
          frameId,
          type: 'viewport-change',
          viewport: canvasSize
        },
        '*'
      );
    };

    notifyFrame();
    const animationChecks = [120, 360, 760].map((delay) =>
      window.setTimeout(notifyFrame, delay)
    );
    const observer = new ResizeObserver((entries) => {
      const nextWidth = Math.round(entries[0]?.contentRect.width ?? iframe.getBoundingClientRect().width);
      if (nextWidth === lastWidth) return;
      lastWidth = nextWidth;
      notifyFrame();
    });
    observer.observe(iframe);
    return () => {
      animationChecks.forEach((timerId) => window.clearTimeout(timerId));
      observer.disconnect();
    };
  }, [frameId, canvasSize]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { source?: string; frameId?: string; height?: number } | null;
      if (!data || data.source !== MESSAGE_SOURCE || data.frameId !== frameId) return;
      const nextHeight = Number(data.height);
      if (!Number.isFinite(nextHeight) || nextHeight <= 0) return;
      setHeight((prev) => {
        const normalized = Math.min(Math.ceil(nextHeight), MAX_AUTO_HEIGHT);
        // Ignore sub-pixel / minor oscillation to prevent resize feedback loops.
        if (prev && Math.abs(prev - normalized) <= 1) return prev;
        return normalized;
      });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [frameId]);

  return (
    <iframe
      ref={iframeRef}
      key={frameRenderKey}
      title="Block preview"
      data-canvas-preview="true"
      className={cn('w-full border-0 bg-transparent pointer-events-none', className)}
      sandbox="allow-scripts allow-same-origin"
      srcDoc={srcDoc}
      style={{ height: height ? `${height}px` : `${minHeight}px` }}
    />
  );
}
