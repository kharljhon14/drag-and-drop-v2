import { useEffect, useMemo, useRef } from 'react';

import { useActiveHeadtagAssets } from '@/hooks/api/settings/use-active-headtag-assets';
import { scopeCssText } from '@/lib/canvas-headtags';
import { resolveCssImports, sanitizeCssText } from '@/lib/css-utils';
import { buildFontStack, extractFontFamilies } from '@/lib/font-utils';
import { getAuthToken } from '@/lib/utils';

const CANVAS_SCOPE = '#canvas-root';
const STYLE_TAG_SELECTOR = 'style[data-canvas-style="true"]';
const SCRIPT_TAG_SELECTOR = '[data-canvas-script="true"]';
const BODY_CLASS_ATTR = 'data-body-class-sync';
const HTML_CLASS_ATTR = 'data-html-class-sync';
const DATA_ATTR_SYNC = 'data-attr-sync';

const formatFontForLoad = (font: string) =>
  font.includes(' ') ? `"${font}"` : font;

export function CanvasHeadTags() {
  const { styleUrls, scriptUrls, inlineStyles, inlineScripts, siteCssUrl, siteJsUrl } = useActiveHeadtagAssets();
  const applyTokenRef = useRef(0);
  const lastStyleSignatureRef = useRef('');
  const activeStyleRef = useRef<HTMLStyleElement | null>(null);

  const styleSignature = useMemo(
    () => JSON.stringify({ styleUrls, inlineStyles }),
    [styleUrls, inlineStyles]
  );

  useEffect(() => {
    if (styleSignature === lastStyleSignatureRef.current) return;
    const controller = new AbortController();
    const applyToken = (applyTokenRef.current += 1);
    const existingStyles = Array.from(document.querySelectorAll(STYLE_TAG_SELECTOR));
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-canvas-style', 'true');
    document.head.appendChild(styleEl);
    let didApply = false;

    const applyStyles = async () => {
      try {
        const cssBlocks: string[] = [];
        const fontFamilies: string[] = [];

        const token = getAuthToken();
        for (const url of styleUrls) {
          try {
            const headers =
              token && siteCssUrl && url === siteCssUrl
                ? { Authorization: `Bearer ${token}` }
                : undefined;
            const response = await fetch(url, { signal: controller.signal, headers });
            if (!response.ok) {
              continue;
            }
            const cssText = await response.text();
            const seenImports = new Set<string>();
            const resolvedCss = await resolveCssImports(
              cssText,
              url,
              controller.signal,
              seenImports
            );
            const sanitizedCss = sanitizeCssText(resolvedCss);
            fontFamilies.push(...extractFontFamilies(sanitizedCss));
            cssBlocks.push(scopeCssText(sanitizedCss, CANVAS_SCOPE));
          } catch {
            // ignore failed stylesheets, keep applying the rest
          }
        }

        if (controller.signal.aborted) return;
        const baseUrl = document.baseURI || window.location.href;
        const inlineSeen = new Set<string>();
        const resolvedInline = inlineStyles
          ? await resolveCssImports(inlineStyles, baseUrl, controller.signal, inlineSeen)
          : '';
        const sanitizedInline = resolvedInline ? sanitizeCssText(resolvedInline) : '';
        if (sanitizedInline) {
          fontFamilies.push(...extractFontFamilies(sanitizedInline));
        }
        const inlineScoped = sanitizedInline ? scopeCssText(sanitizedInline, CANVAS_SCOPE) : '';
        const scopedRoot = `:where(${CANVAS_SCOPE})`;
        const uniqueFonts = Array.from(new Set(fontFamilies));
        const bodyFont = uniqueFonts.length > 0 ? buildFontStack(uniqueFonts[0], 'sans-serif') : '';
        const headingFont =
          uniqueFonts.length > 0
            ? buildFontStack(uniqueFonts[1] ?? uniqueFonts[0], 'sans-serif')
            : '';
        const contentScope = `:where(${CANVAS_SCOPE}) :where([data-canvas-text], [data-canvas-preview])`;
        const headingScope = `:where(${CANVAS_SCOPE}) :where([data-canvas-text] h1, [data-canvas-text] h2, [data-canvas-text] h3, [data-canvas-text] h4, [data-canvas-text] h5, [data-canvas-text] h6, [data-canvas-preview] h1, [data-canvas-preview] h2, [data-canvas-preview] h3, [data-canvas-preview] h4, [data-canvas-preview] h5, [data-canvas-preview] h6)`;
        const baseReset =
          uniqueFonts.length > 0
            ? [
                `${scopedRoot} { --canvas-font-body: ${bodyFont}; --canvas-font-heading: ${headingFont}; }`,
                `${contentScope} { font-family: var(--canvas-font-body); }`,
                `${headingScope} { font-family: var(--canvas-font-heading); }`
              ].join('\n')
            : '';
        if (applyToken !== applyTokenRef.current || controller.signal.aborted) return;
        styleEl.textContent = [baseReset, ...cssBlocks, inlineScoped]
          .filter(Boolean)
          .join('\n');
        lastStyleSignatureRef.current = styleSignature;
        didApply = true;
        existingStyles.forEach((el) => {
          if (el !== styleEl) el.remove();
        });
        if (activeStyleRef.current && activeStyleRef.current !== styleEl) {
          activeStyleRef.current.remove();
        }
        activeStyleRef.current = styleEl;

        if (document.fonts && uniqueFonts.length > 0) {
          try {
            await Promise.all(
              uniqueFonts.map((font) =>
                document.fonts.load(`1em ${formatFontForLoad(font)}`)
              )
            );
          } catch {
            // ignore font load failures; styles are already applied
          }
        }
      } catch {
        if (controller.signal.aborted) return;
        if (applyToken !== applyTokenRef.current) return;
        styleEl.remove();
      }
    };

    applyStyles();

    return () => {
      controller.abort();
      if (!didApply) {
        styleEl.remove();
      }
    };
  }, [styleUrls, inlineStyles, siteCssUrl, styleSignature]);

  useEffect(() => {
    return () => {
      activeStyleRef.current?.remove();
      activeStyleRef.current = null;
      lastStyleSignatureRef.current = '';
    };
  }, []);

  useEffect(() => {
    const root = document.querySelector<HTMLElement>(CANVAS_SCOPE);
    if (!root) return;

    root.querySelectorAll(SCRIPT_TAG_SELECTOR).forEach((el) => el.remove());

    if (!scriptUrls.length && inlineScripts.length === 0) return;

    const host = document.createElement('div');
    host.setAttribute('data-canvas-script-host', 'true');
    host.style.display = 'none';
    root.appendChild(host);
    const scripts: HTMLScriptElement[] = [];
    let isActive = true;
    const token = getAuthToken();

    const loadScripts = async () => {
      const bootstrap = document.createElement('script');
      bootstrap.text = 'window.settings = window.settings || {};';
      bootstrap.setAttribute('data-canvas-script', 'true');
      host.appendChild(bootstrap);
      scripts.push(bootstrap);

      for (const url of scriptUrls) {
        if (!isActive) return;
        const shouldInjectInline = Boolean(token && siteJsUrl && url === siteJsUrl);
        if (shouldInjectInline) {
          try {
            const response = await fetch(url, {
              headers: { Authorization: `Bearer ${token}` }
            });
            if (!response.ok) {
              throw new Error('Failed to load site JS');
            }
            const script = document.createElement('script');
            script.text = await response.text();
            script.setAttribute('data-canvas-script', 'true');
            host.appendChild(script);
            scripts.push(script);
            continue;
          } catch {
            // fallback to src-based script if fetch fails
          }
        }
        await new Promise<void>((resolve) => {
          const script = document.createElement('script');
          script.src = url;
          script.async = false;
          script.defer = false;
          script.setAttribute('data-canvas-script', 'true');
          script.onload = () => resolve();
          script.onerror = () => resolve();
          host.appendChild(script);
          scripts.push(script);
        });
      }

      if (!isActive) return;
      inlineScripts.forEach((content) => {
        const script = document.createElement('script');
        script.text = content;
        script.setAttribute('data-canvas-script', 'true');
        host.appendChild(script);
        scripts.push(script);
      });
    };

    loadScripts();

    return () => {
      isActive = false;
      scripts.forEach((script) => script.remove());
      host.remove();
    };
  }, [scriptUrls, inlineScripts, siteJsUrl]);

  useEffect(() => {
    const root = document.querySelector<HTMLElement>(CANVAS_SCOPE);
    if (!root) return;

    const applyClassSync = () => {
      const nextBody = Array.from(document.body?.classList ?? []).join(' ');
      const prevBody = root.getAttribute(BODY_CLASS_ATTR) ?? '';
      if (prevBody) {
        root.classList.remove(...prevBody.split(/\s+/).filter(Boolean));
      }
      if (nextBody) {
        root.classList.add(...nextBody.split(/\s+/).filter(Boolean));
      }
      root.setAttribute(BODY_CLASS_ATTR, nextBody);

      const nextHtml = Array.from(document.documentElement?.classList ?? []).join(' ');
      const prevHtml = root.getAttribute(HTML_CLASS_ATTR) ?? '';
      if (prevHtml) {
        root.classList.remove(...prevHtml.split(/\s+/).filter(Boolean));
      }
      if (nextHtml) {
        root.classList.add(...nextHtml.split(/\s+/).filter(Boolean));
      }
      root.setAttribute(HTML_CLASS_ATTR, nextHtml);
    };

    const applyDataAttrSync = () => {
      const attrs = new Map<string, string>();
      const collect = (el: Element | null) => {
        if (!el) return;
        Array.from(el.attributes).forEach((attr) => {
          if (attr.name.startsWith('data-')) {
            attrs.set(attr.name, attr.value);
          }
        });
      };
      collect(document.documentElement);
      collect(document.body);

      const prevAttr = root.getAttribute(DATA_ATTR_SYNC) ?? '';
      const prevNames = prevAttr.split(' ').filter(Boolean);
      prevNames.forEach((name) => {
        if (!attrs.has(name)) {
          root.removeAttribute(name);
        }
      });

      attrs.forEach((value, name) => {
        root.setAttribute(name, value);
      });

      root.setAttribute(DATA_ATTR_SYNC, Array.from(attrs.keys()).join(' '));
    };

    applyClassSync();
    applyDataAttrSync();
    const observer = new MutationObserver(applyClassSync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    if (document.body) {
      observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
    const dataObserver = new MutationObserver(applyDataAttrSync);
    dataObserver.observe(document.documentElement, { attributes: true });
    if (document.body) {
      dataObserver.observe(document.body, { attributes: true });
    }

    return () => {
      observer.disconnect();
      dataObserver.disconnect();
      const prevBody = root.getAttribute(BODY_CLASS_ATTR) ?? '';
      if (prevBody) {
        root.classList.remove(...prevBody.split(/\s+/).filter(Boolean));
      }
      root.removeAttribute(BODY_CLASS_ATTR);
      const prevHtml = root.getAttribute(HTML_CLASS_ATTR) ?? '';
      if (prevHtml) {
        root.classList.remove(...prevHtml.split(/\s+/).filter(Boolean));
      }
      root.removeAttribute(HTML_CLASS_ATTR);
      const prevAttr = root.getAttribute(DATA_ATTR_SYNC) ?? '';
      prevAttr
        .split(' ')
        .filter(Boolean)
        .forEach((name) => root.removeAttribute(name));
      root.removeAttribute(DATA_ATTR_SYNC);
    };
  }, []);

  return null;
}
