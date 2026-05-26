import { useEffect, useRef } from 'react';

import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useGetHeadtags } from '@/hooks/api/instance/use-get-headtags';
import { usePreviewKey } from '@/hooks/api/settings/use-get-preview-key';
import { convertHeadtagToHtml, generateHtmlNodes } from '@/lib/utils';
import type { LayoutTree } from '@/types/layout';

export function PageEditor({ layout }: { layout: LayoutTree }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const headtags = useGetHeadtags();
  const { previewKey } = usePreviewKey();
  const { currentInstance } = useCurrentInstance();

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const iframeDoc = iframe.contentDocument!;
    const iframeWin = iframe.contentWindow!;

    // Clear any previous content
    while (iframeDoc.firstChild) iframeDoc.removeChild(iframeDoc.firstChild);

    // Build a basic HTML structure safely
    const htmlEl = iframeDoc.createElement('html');
    const head = iframeDoc.createElement('head');
    const body = iframeDoc.createElement('body');

    iframeDoc.appendChild(htmlEl);
    htmlEl.appendChild(head);
    htmlEl.appendChild(body);

    // meta tags
    const metaCharset = iframeDoc.createElement('meta');
    metaCharset.setAttribute('charset', 'utf-8');
    const metaViewport = iframeDoc.createElement('meta');
    metaViewport.setAttribute('name', 'viewport');
    metaViewport.setAttribute('content', 'width=device-width, initial-scale=1');
    head.append(metaCharset, metaViewport);

    if (headtags.isSuccess) {
      headtags.data.data
        .sort((a, b) => Number(a.sort) - Number(b.sort))
        .forEach((headtag) => {
          const el = convertHeadtagToHtml(iframeDoc, headtag);

          if (el) head.appendChild(el);
        });
    }
    const siteCss = iframeDoc.createElement('link');

    siteCss.setAttribute(
      'href',
      `https://${currentInstance?.randomHash}-dev.webengine.zesty.io/site.css?zpw=${previewKey}`
    );
    siteCss.setAttribute('rel', 'stylesheet');
    siteCss.setAttribute('type', 'text/css');

    const siteJs = iframeDoc.createElement('script');

    siteJs.setAttribute(
      'src',
      `https://${currentInstance?.randomHash}-dev.webengine.zesty.io/site.js?zpw=${previewKey}`
    );

    siteJs.setAttribute('type', 'text/javascript');

    head.appendChild(siteCss);
    head.appendChild(siteJs);
    const rootKey = Object.keys(layout)[0];
    const rootNode = layout[rootKey];

    const generatedHtml = generateHtmlNodes(rootNode, iframeDoc);
    body.appendChild(generatedHtml);

    iframeWin.focus();
  }, [layout, headtags.isSuccess, headtags.data, currentInstance?.randomHash, previewKey]);

  return (
    <iframe
      ref={iframeRef}
      title="Page Preview"
      className="w-full h-full"
    />
  );
}
