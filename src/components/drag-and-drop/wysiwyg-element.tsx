import { Editor } from '@tinymce/tinymce-react';
import { Copy, GripVertical, SlidersHorizontal, Trash2 } from 'lucide-react';
import {
  type ChangeEvent,
  type CSSProperties,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import type { Editor as TinyMCEEditor } from 'tinymce';

import type { DataElement } from '@/const';
import { useGetMediaElements } from '@/hooks/api/media/use-get-media-elements';
import {
  resolveUploadedMediaLabel,
  resolveUploadedMediaUrl,
  useUploadMediaFile
} from '@/hooks/api/media/use-upload-media-file';
import { useCurrentModel } from '@/hooks/api/models/use-current-model';
import { useActiveHeadtagAssets } from '@/hooks/api/settings/use-active-headtag-assets';
import { useHeadtagFonts } from '@/hooks/api/settings/use-headtag-fonts';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { useSelectedElement } from '@/hooks/drag-and-drop/use-selected-element';
import { appToast } from '@/hooks/use-app-toast';
import { useDebouncedCallback } from '@/hooks/use-debounced-callback';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { hasParsley } from '@/lib/content-html';
import { buildFontStack } from '@/lib/font-utils';
import { parseInlineStyle } from '@/lib/inline-style';
import {
  extractParsleyBindings,
  hasParsleyBinding,
  parseParsleyBinding,
  stripParsleyBindings
} from '@/lib/parsley-binding';

import { Button } from '../ui/button';
import { Dialog, DialogContent } from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { PropertiesSection } from '../ui/properties-section';
import { Sheet, SheetContent, sheetPanelClass, SheetTrigger } from '../ui/sheet';
import { StyleEditorDialog } from '../ui/style-editor-dialog';
import ClassSelector from './class-selector';
import { MediaLibraryPicker } from './media-library-picker';
import SpacingControls from './spacing-controls';

interface Props {
  elementId: string;
  mode?: 'canvas' | 'panel';
}

const PARSLEY_BINDING_REGEX = /\{\{\s*([A-Za-z0-9_]+)(?:\.first\(\))?\.([A-Za-z0-9_]+)(?:\.(getImage|escapeForJs)\(\))?\s*\}\}/g;
const PARSLEY_BINDING_SINGLE_REGEX = /\{\{\s*([A-Za-z0-9_]+)(?:\.first\(\))?\.([A-Za-z0-9_]+)(?:\.(getImage|escapeForJs)\(\))?\s*\}\}/;
const toKebabCase = (value: string) => value.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);

const startCase = (value: string) =>
  value
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');

const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const bindingTokenToLabel = (token: string, currentModelLabel?: string) => {
  const match = token.match(PARSLEY_BINDING_SINGLE_REGEX);
  if (!match) return token;
  const [, model, field] = match;
  const modelLabel = model === 'this' ? currentModelLabel || 'This' : startCase(model);
  return `${modelLabel} - ${startCase(field)}`;
};

const tokensToBindingChips = (value: string, currentModelLabel?: string) =>
  value.replace(PARSLEY_BINDING_REGEX, (match) => {
    const label = bindingTokenToLabel(match, currentModelLabel);
    const tokenAttr = escapeHtml(match);
    return `<span class="pvl-binding-chip" contenteditable="false" data-mce-contenteditable="false" data-parsley-token="${tokenAttr}">
  <span class="pvl-binding-chip-label">${escapeHtml(label)}</span>
  <span class="pvl-binding-chip-remove" data-remove-binding="true" title="Remove binding" role="button" aria-label="Remove binding">&times;</span>
</span>`;
  });

const bindingChipsToTokens = (value: string) => {
  if (!value) return '';

  if (typeof window !== 'undefined' && 'DOMParser' in window) {
    const doc = new DOMParser().parseFromString(`<div id="root">${value}</div>`, 'text/html');
    const root = doc.querySelector('#root');
    root?.querySelectorAll<HTMLElement>('[data-parsley-token]').forEach((node) => {
      const token = node.getAttribute('data-parsley-token') ?? '';
      const textNode = doc.createTextNode(token);
      node.replaceWith(textNode);
    });
    return root?.innerHTML ?? value;
  }

  return value.replace(
    /<span[^>]*data-parsley-token="([^"]+)"[^>]*>[\s\S]*?<\/span>/g,
    (_match, token) => token
  );
};

const buildInlineStyleString = (style: Record<string, string | number>) =>
  Object.entries(style)
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
    .map(([key, value]) => {
      const cssKey = key.startsWith('--') ? key : toKebabCase(key);
      return `${cssKey}:${String(value).trim()}`;
    })
    .join(';');


export default function WYSIWYGElement({ elementId, mode = 'canvas' }: Props) {
  const setCanvasElements = useCanvasElements((state) => state.setCanvasElements);
  const mediaQuery = useGetMediaElements();
  const fontsQuery = useHeadtagFonts();
  const { styleUrls } = useActiveHeadtagAssets();
  const { currentModel } = useCurrentModel();
  const editorRef = useRef<TinyMCEEditor | null>(null);
  const lastManualValueRef = useRef<string>('');
  const setSelectedElementId = useSelectedElement((state) => state.setSelectedElementId);
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const showSheet = mode === 'canvas' && isMobile;
  const [mediaOpen, setMediaOpen] = useState(false);
  const [pendingMediaContent, setPendingMediaContent] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const lockRef = useRef(false);
  const replaceTargetRef = useRef<Node | null>(null);
  const mediaUploadInputRef = useRef<HTMLInputElement | null>(null);
  const contentRef = useRef<string>('');
  const [value, setValue] = useState('');
  const uploadMediaMutation = useUploadMediaFile();

  const currentElement = useCanvasElements(
    useCallback(
      (state) => state.canvasElements.find((item) => item.id === elementId),
      [elementId]
    )
  );
  const customClassName = currentElement?.obj.className ?? '';
  const customStyle = currentElement?.obj.inlineStyle ?? '';
  const customId = currentElement?.obj.htmlId ?? '';
  const bindingSource =
    currentElement?.obj.templateContent ??
    currentElement?.obj.templateHtmlString ??
    currentElement?.obj.content ??
    '';
  const persistedManualValue = currentElement?.obj.manualContent ?? '';
  const inlineStyle = useMemo(() => parseInlineStyle(customStyle), [customStyle]);
  const editorBodyClass = useMemo(
    () => ['pvlRichtext', customClassName].filter(Boolean).join(' '),
    [customClassName]
  );
  const binding = useMemo(
    () => parseParsleyBinding(bindingSource),
    [bindingSource]
  );
  const isConnected = hasParsleyBinding(bindingSource);
  const bindingTokens = useMemo(() => extractParsleyBindings(bindingSource), [bindingSource]);
  const bindingLabel = binding
    ? bindingTokens.length > 1
      ? `${bindingTokens.length} connected fields`
      : `${binding.model}.${binding.field}${binding.modifier ? `.${binding.modifier}()` : ''}`
    : bindingTokens.length > 1
      ? `${bindingTokens.length} connected fields`
      : 'Dynamic content';

  const fontFamilies = useMemo(() => fontsQuery.data?.fonts ?? [], [fontsQuery.data]);
  const fontFaceCss = useMemo(() => fontsQuery.data?.fontFaceCss ?? '', [fontsQuery.data]);
  const bodyFont = useMemo(
    () => buildFontStack(fontFamilies[0] ?? 'Space Grotesk', 'sans-serif'),
    [fontFamilies]
  );
  const headingFont = useMemo(
    () =>
      buildFontStack(
        fontFamilies[1] ?? fontFamilies[0] ?? 'Space Grotesk',
        'sans-serif'
      ),
    [fontFamilies]
  );
  const fontFamilyFormats = useMemo(() => {
    const families = fontFamilies.length > 0 ? fontFamilies : ['Space Grotesk'];
    return families
      .map((font) => `${font}=${buildFontStack(font, 'sans-serif')}`)
      .join(';');
  }, [fontFamilies]);

  const contentStyle = useMemo(() => {
    const fontFaceBlock = fontFaceCss ? `${fontFaceCss}\n` : '';
    return `${fontFaceBlock}.pvlRichtext { font-family: ${bodyFont}; color: #0f172a; font-size: 16px; }
.pvlRichtext h1, .pvlRichtext h2, .pvlRichtext h3, .pvlRichtext h4, .pvlRichtext h5, .pvlRichtext h6 { font-family: ${headingFont}; font-weight: 700; letter-spacing: -0.02em; }
.pvlRichtext p, .pvlRichtext a, .pvlRichtext li, .pvlRichtext ul, .pvlRichtext ol, .pvlRichtext blockquote { font-family: ${bodyFont}; }
.pvlRichtext img { max-width: 100%; height: auto; }
.pvlRichtext .pvl-binding-chip { display: inline-flex; align-items: center; gap: 6px; padding: 2px 6px; border-radius: 999px; background: #dcfce7; color: #166534; font-size: 12px; font-weight: 600; line-height: 1.4; white-space: nowrap; }
.pvlRichtext .pvl-binding-chip-remove { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border-radius: 999px; font-size: 12px; background: rgba(22, 101, 52, 0.14); cursor: pointer; }
.pvlRichtext .pvl-binding-chip-remove:hover { background: rgba(22, 101, 52, 0.24); }`;
  }, [bodyFont, fontFaceCss, headingFont]);

  const editorKey = useMemo(
    () => `${fontFamilies.join('|')}::${fontFaceCss.length}::${styleUrls.join('|')}`,
    [fontFamilies, fontFaceCss, styleUrls]
  );

  const editorContentCss = useMemo(
    () => ['/tinymce/skins/content/default/content.min.css', ...styleUrls],
    [styleUrls]
  );

  useEffect(() => {
    const nextValue = currentElement?.obj.content ?? '';
    const displayValue = tokensToBindingChips(nextValue, currentModel?.label);
    contentRef.current = nextValue;
    setValue(displayValue);
    setIsLocked(Boolean(currentElement?.type === 'wysiwyg_basic' && hasParsley(nextValue)));
    if (!hasParsley(nextValue)) {
      lastManualValueRef.current = nextValue;
    }
  }, [currentElement?.obj.content, currentElement?.type, currentModel?.label]);

  useEffect(() => {
    const body = editorRef.current?.getBody();
    if (!body) return;
    body.className = editorBodyClass;
  }, [editorBodyClass]);

  useEffect(() => {
    lockRef.current = isLocked;
  }, [isLocked]);

  const buildHtmlString = (
    content: string,
    overrides?: { className?: string; inlineStyle?: string; htmlId?: string }
  ) => {
    const resolvedClass = overrides?.className ?? customClassName;
    const resolvedStyle = overrides?.inlineStyle ?? customStyle;
    const resolvedId = overrides?.htmlId ?? customId;
    const classes = ['pvlRichtext', resolvedClass].filter(Boolean).join(' ');
    const classAttr = classes ? ` class="${classes}"` : '';
    const styleAttr = resolvedStyle ? ` style="${resolvedStyle}"` : '';
    const idAttr = resolvedId ? ` id="${resolvedId}"` : '';
    return `<div${idAttr}${classAttr}${styleAttr}>${content}</div>`;
  };

  const debouncedUpdate = useDebouncedCallback(
    (content: string) => {
      updateElementMeta({
        content,
        manualContent: hasParsley(content) ? persistedManualValue : content,
        htmlString: buildHtmlString(content)
      });
    },
    150
  );

  const updateElementMeta = (updates: Partial<DataElement['obj']>) => {
    setCanvasElements((items) =>
      items.map((item) =>
        item.id === elementId
          ? (() => {
              const nextObj = { ...item.obj, ...updates };
              if ('content' in updates && updates.content !== undefined) {
                nextObj.templateContent = updates.templateContent ?? updates.content;
              }
              if ('htmlString' in updates && updates.htmlString !== undefined) {
                nextObj.templateHtmlString = updates.templateHtmlString ?? updates.htmlString;
              }
              return { ...item, obj: nextObj };
            })()
          : item
      )
    );
  };

  const handleDisconnect = () => {
    debouncedUpdate.cancel();
    setIsLocked(false);
    const sourceValue =
      currentElement?.obj.templateContent ?? currentElement?.obj.content ?? contentRef.current ?? '';
    const stripped = stripParsleyBindings(sourceValue);
    const nextValue =
      stripped.trim().length > 0
        ? stripped
        : persistedManualValue || lastManualValueRef.current || '';
    const displayValue = tokensToBindingChips(nextValue, currentModel?.label);
    const editor = editorRef.current;
    if (editor) {
      editor.setContent(displayValue);
    }
    contentRef.current = nextValue;
    setValue(displayValue);
    const nextHtml = buildHtmlString(nextValue);
    updateElementMeta({
      content: nextValue,
      templateContent: nextValue,
      manualContent: nextValue,
      htmlString: nextHtml,
      templateHtmlString: nextHtml
    });
  };

  const updateInlineStyleProperty = (key: keyof CSSProperties, value: string) => {
    const nextStyle = { ...inlineStyle } as Record<string, string>;
    if (!value) {
      delete nextStyle[key as string];
    } else {
      nextStyle[key as string] = value;
    }
    const inlineStyleValue = buildInlineStyleString(nextStyle);
    const content = contentRef.current || currentElement?.obj.content || '';
    updateElementMeta({
      inlineStyle: inlineStyleValue,
      htmlString: buildHtmlString(content, { inlineStyle: inlineStyleValue })
    });
  };

  const handleDuplicate = () => {
    setCanvasElements((items) => {
      const idx = items.findIndex((item) => item.id === elementId);
      if (idx === -1) return items;

      const source = items[idx];
      const newId = `${source.id}-copy-${Date.now()}`;
      const cloned: DataElement = {
        ...source,
        id: newId,
        parentColumnId: source.parentColumnId,
        obj: { ...source.obj }
      };

      const next: DataElement[] = [];
      for (const item of items) {
        next.push(item);
        if (item.id === elementId) {
          next.push(cloned);
        }
      }

      return next;
    });
  };

  const handleDelete = () => {
    setCanvasElements((items) => items.filter((item) => item.id !== elementId));
  };

  const mediaOptions = useMemo(() => {
    const images = mediaQuery.data?.images ?? [];
    const videos = mediaQuery.data?.videos ?? [];
    return [...images, ...videos];
  }, [mediaQuery.data?.images, mediaQuery.data?.videos]);

  const insertMedia = useCallback(
    (media: { type: 'image' | 'video' | 'other'; url: string; label?: string }) => {
    const editor = editorRef.current;
    if (!editor) return;
    const url = media.url;
    if (!url) return;
    const replaceNode = replaceTargetRef.current;
    const label = media.label ?? '';
    if (replaceNode && replaceNode.nodeType === Node.ELEMENT_NODE) {
      const element = replaceNode as HTMLElement;
      if (media.type === 'image') {
        if (element.tagName === 'IMG') {
          editor.dom.setAttrib(element, 'src', url);
          if (label) editor.dom.setAttrib(element, 'alt', label);
        } else {
          const next = editor.dom.create('img', { src: url, alt: label });
          editor.dom.replace(next, element);
        }
        editor.nodeChanged();
      } else if (media.type === 'video') {
        if (element.tagName === 'VIDEO') {
          editor.dom.setAttrib(element, 'src', url);
          editor.dom.setAttrib(element, 'controls', 'controls');
        } else {
          const next = editor.dom.create('video', { src: url, controls: 'controls' });
          editor.dom.replace(next, element);
        }
        editor.nodeChanged();
      }
      replaceTargetRef.current = null;
      setMediaOpen(false);
      setPendingMediaContent('');
      return;
    }

    if (media.type === 'image') {
      editor.insertContent(`<img src="${url}" alt="${label}" />`);
    } else if (media.type === 'video') {
      editor.insertContent(`<video controls src="${url}"></video>`);
    } else {
      editor.insertContent(
        `<a href="${url}" target="_blank" rel="noopener">${label || url}</a>`
      );
    }
    setMediaOpen(false);
    setPendingMediaContent('');
  }, []);

  const isLikelyVideoUrl = (url: string) =>
    /(youtube\.com|youtu\.be|vimeo\.com|\.mp4($|[?#])|\.webm($|[?#])|\.ogg($|[?#])|\.mov($|[?#]))/i.test(
      url
    );

  const handleApplyPendingMedia = useCallback(() => {
    const nextValue = pendingMediaContent.trim();
    if (!nextValue) return;

    const selected = mediaOptions.find((item) => item.obj.content === nextValue);
    if (selected) {
      const selectedType: 'image' | 'video' | 'other' =
        selected.type === 'video' ? 'video' : selected.type === 'image' ? 'image' : 'other';
      insertMedia({
        type: selectedType,
        url: selected.obj.content,
        label: selected.name
      });
      return;
    }

    insertMedia({
      type: isLikelyVideoUrl(nextValue) ? 'video' : 'image',
      url: nextValue
    });
  }, [insertMedia, mediaOptions, pendingMediaContent]);

  const handleUploadMediaFile = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;

      try {
        const uploaded = await uploadMediaMutation.mutateAsync({ file });
        const uploadedUrl = resolveUploadedMediaUrl(uploaded);
        if (!uploadedUrl) {
          throw new Error('Upload completed but no media URL was returned.');
        }
        setPendingMediaContent(uploadedUrl);
        appToast.success('Media uploaded', `${resolveUploadedMediaLabel(uploaded)} added to DAM.`);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unable to upload media.';
        appToast.error('Upload failed', message);
      }
    },
    [uploadMediaMutation]
  );

  const openMediaPicker = useCallback(() => {
    const editor = editorRef.current;
    if (editor) {
      const node = editor.selection?.getNode();
      if (node && node.nodeType === Node.ELEMENT_NODE) {
        const tag = (node as HTMLElement).tagName;
        if (tag === 'IMG' || tag === 'VIDEO') {
          replaceTargetRef.current = node;
          setPendingMediaContent((node as HTMLElement).getAttribute('src') ?? '');
        } else {
          replaceTargetRef.current = null;
          setPendingMediaContent('');
        }
      }
    }
    setMediaOpen(true);
  }, []);

  const setupEditor = useCallback(
    (editor: TinyMCEEditor) => {
      const openSocialMediaEmbedDialog = () => {
        editor.windowManager.open({
          title: 'Embed Social Media',
          body: {
            type: 'panel',
            items: [
              {
                type: 'selectbox',
                name: 'service',
                label: 'Service',
                items: [
                  { text: 'Instagram', value: 'instagram' },
                  { text: 'YouTube', value: 'youtube' },
                  { text: 'Twitframe', value: 'twitframe' }
                ]
              },
              {
                type: 'input',
                name: 'id',
                label: 'Unique Post ID'
              }
            ]
          },
          buttons: [
            { type: 'cancel', text: 'Close' },
            { type: 'submit', text: 'Save', primary: true }
          ],
          onSubmit: (api) => {
            const data = api.getData() as { service?: string; id?: string };
            const id = String(data.id ?? '').trim();
            if (!id) {
              api.close();
              return;
            }

            let iframe = '';
            switch (data.service) {
              case 'instagram':
                iframe = `<iframe src="https://www.instagram.com/p/${id}/embed/captioned" height="600" width="500"></iframe>`;
                break;
              case 'youtube':
                iframe = `<iframe src="https://www.youtube.com/embed/${id}?modestbranding=1&rel=0" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" height="315" width="560"></iframe>`;
                break;
              case 'twitframe':
                iframe = `<iframe src="https://twitframe.com/show?url=${encodeURIComponent(id)}" height="315" width="560"></iframe>`;
                break;
              default:
                iframe = `<iframe src="" height="315" width="560"></iframe>`;
            }

            editor.insertContent(iframe);
            api.close();
          }
        });
      };

      let currentImageNode: HTMLElement | null = null;
      const openImageResizerDialog = () => {
        if (!currentImageNode) return;
        const initialWidth =
          currentImageNode.getAttribute('width')
          ?? String((currentImageNode as HTMLImageElement).naturalWidth || '');
        const initialHeight =
          currentImageNode.getAttribute('height')
          ?? String((currentImageNode as HTMLImageElement).naturalHeight || '');

        editor.windowManager.open({
          title: 'Resize image',
          body: {
            type: 'panel',
            items: [
              { type: 'input', name: 'width', label: 'Width (px)' },
              { type: 'input', name: 'height', label: 'Height (px)' }
            ]
          },
          initialData: {
            width: initialWidth,
            height: initialHeight
          },
          buttons: [
            { type: 'cancel', text: 'Cancel' },
            { type: 'submit', text: 'Save', primary: true }
          ],
          onSubmit: (api) => {
            const data = api.getData() as { width?: string; height?: string };
            const width = String(data.width ?? '').trim();
            const height = String(data.height ?? '').trim();
            if (!currentImageNode) {
              api.close();
              return;
            }

            if (width) editor.dom.setAttrib(currentImageNode, 'width', width);
            if (height) editor.dom.setAttrib(currentImageNode, 'height', height);

            const src = currentImageNode.getAttribute('src') ?? '';
            if (src && (width || height)) {
              try {
                const srcUrl = new URL(src, window.location.origin);
                if (width) srcUrl.searchParams.set('width', width);
                if (height) srcUrl.searchParams.set('height', height);
                editor.dom.setAttrib(currentImageNode, 'src', srcUrl.toString());
              } catch {
                // keep original src when URL parsing fails
              }
            }

            editor.nodeChanged();
            api.close();
          }
        });
      };

      editor.ui.registry.addButton('zestyMedia', {
        icon: 'image',
        tooltip: 'Insert from Content.one Media',
        onAction: openMediaPicker
      });
      editor.addCommand('mceZestyMediaApp', openMediaPicker);
      editor.addCommand('mceSocialMediaEmbed', openSocialMediaEmbedDialog);
      editor.ui.registry.addButton('socialmediaembed', {
        icon: 'embed',
        tooltip: 'Embed a social media post',
        onAction: openSocialMediaEmbedDialog
      });
      editor.ui.registry.addButton('zestyImageResizer', {
        icon: 'resize',
        tooltip: 'Resize image dimensions',
        onAction: openImageResizerDialog
      });
      editor.ui.registry.addContextToolbar('zestyImageResizer', {
        predicate: (node) => {
          if (node.nodeName.toLowerCase() === 'img') {
            currentImageNode = node as HTMLElement;
            return true;
          }
          return false;
        },
        items: 'zestyImageResizer',
        position: 'node',
        scope: 'node'
      });
      editor.ui.registry.addAutocompleter('slashcommands', {
        trigger: '/',
        minChars: 0,
        columns: 1,
        fetch: (pattern: string, _maxResults: number, _fetchOptions: Record<string, unknown>) => {
          const actions: Array<{
            text: string;
            icon: string;
            action: () => void;
          }> = [
            { text: 'Image', icon: 'image', action: () => editor.execCommand('mceZestyMediaApp') },
            { text: 'Video', icon: 'embed', action: () => editor.execCommand('mceMedia') },
            { text: 'Paragraph', icon: 'paragraph', action: () => editor.execCommand('mceInsertContent', false, '<p>Paragraph</p>') },
            { text: 'Heading 1', icon: 'heading1', action: () => editor.execCommand('mceInsertContent', false, '<h1>Heading 1</h1>') },
            { text: 'Heading 2', icon: 'heading2', action: () => editor.execCommand('mceInsertContent', false, '<h2>Heading 2</h2>') },
            { text: 'Heading 3', icon: 'heading3', action: () => editor.execCommand('mceInsertContent', false, '<h3>Heading 3</h3>') },
            { text: 'Heading 4', icon: 'heading4', action: () => editor.execCommand('mceInsertContent', false, '<h4>Heading 4</h4>') },
            { text: 'Heading 5', icon: 'heading5', action: () => editor.execCommand('mceInsertContent', false, '<h5>Heading 5</h5>') },
            { text: 'Heading 6', icon: 'heading6', action: () => editor.execCommand('mceInsertContent', false, '<h6>Heading 6</h6>') },
            { text: 'Quote', icon: 'quote', action: () => editor.execCommand('mceBlockQuote') },
            { text: 'Code Block', icon: 'code-sample', action: () => editor.execCommand('CodeSample') },
            { text: 'Link', icon: 'link', action: () => editor.execCommand('mceLink') },
            { text: 'Embed Social Media', icon: 'embed', action: () => editor.execCommand('mceSocialMediaEmbed') },
            { text: 'Table', icon: 'table', action: () => editor.execCommand('mceInsertTableDialog') },
            { text: 'Bulleted list', icon: 'unordered-list', action: () => editor.execCommand('InsertUnorderedList') },
            { text: 'Numbered list', icon: 'ordered-list', action: () => editor.execCommand('InsertOrderedList') },
            { text: 'Time', icon: 'insert-time', action: () => editor.execCommand('mceInsertTime') },
            { text: 'Special Character', icon: 'insert-character', action: () => editor.execCommand('mceShowCharmap') },
            { text: 'Emoji', icon: 'emoji', action: () => editor.execCommand('mceEmoticons') }
          ];

          const needle = pattern.toLowerCase();
          const filtered = actions.filter((action) => action.text.toLowerCase().includes(needle));
          return Promise.resolve(
            filtered.map((action) => ({
              value: action.text,
              text: action.text,
              icon: action.icon,
              meta: action
            }))
          );
        },
        onAction: (autocompleteApi, range, _value, meta) => {
          editor.selection.setRng(range);
          editor.execCommand('Delete');
          meta.action();
          autocompleteApi.hide();
        }
      });
      editor.on('click', (event) => {
        const target = event.target as HTMLElement | null;
        if (!target?.closest('[data-remove-binding="true"]')) return;
        const chip = target.closest<HTMLElement>('[data-parsley-token]');
        if (!chip) return;
        editor.dom.remove(chip);
        const html = editor.getContent();
        const nextValue = bindingChipsToTokens(html);
        contentRef.current = nextValue;
        setValue(html);
        setIsLocked(Boolean(currentElement?.type === 'wysiwyg_basic' && hasParsley(nextValue)));
        debouncedUpdate.run(nextValue);
      });
      editor.on('keydown', (event) => {
        if (!lockRef.current) return;
        event.preventDefault();
      });
    },
    [currentElement?.type, debouncedUpdate, openMediaPicker]
  );

  const fullEditorInit = useMemo(
    () => ({
      base_url: '/tinymce',
      suffix: '.min',
      skin_url: '/tinymce/skins/ui/oxide',
      content_css: editorContentCss,
      statusbar: false,
      inline: false,
      menubar: false,
      body_class: 'pvlRichtext',
      block_formats:
        'Paragraph=p; Heading 1=h1; Heading 2=h2; Heading 3=h3; Heading 4=h4; Heading 5=h5; Heading 6=h6; Quote=blockquote; Preformatted=pre;',
      font_family_formats: fontFamilyFormats,
      font_size_formats: '12px 14px 16px 18px 20px 24px 30px 36px',
      toolbar_mode: 'wrap' as const,
      contextmenu: 'bold italic link | copy paste' as const,
      relative_urls: false,
      branding: false,
      zindex: 70000,
      object_resizing: true,
      quickbars_insert_toolbar: false,
      quickbars_image_toolbar: false,
      quickbars_selection_toolbar:
        'blocks | bold italic underline backcolor superscript subscript strikethrough removeformat | alignleft aligncenter alignright alignjustify | bullist numlist outdent indent',
      plugins: [
        'advlist',
        'autolink',
        'autoresize',
        'charmap',
        'code',
        'codesample',
        'emoticons',
        'help',
        'image',
        'insertdatetime',
        'link',
        'lists',
        'media',
        'preview',
        'quickbars',
        'searchreplace',
        'table',
        'visualblocks',
        'visualchars',
        'wordcount'
      ],
      toolbar:
        'blocks fontfamily fontsize | bold italic underline strikethrough backcolor | zestyMedia media link socialmediaembed table | alignleft aligncenter alignright alignjustify bullist numlist outdent indent | searchreplace superscript subscript removeformat | codesample insertdatetime charmap emoticons | undo redo | code preview',
      content_style: contentStyle,
      setup: setupEditor
    }),
    [
      contentStyle,
      editorContentCss,
      fontFamilyFormats,
      setupEditor
    ]
  );

  const canvasEditorInit = useMemo(
    () => ({
      ...fullEditorInit,
      inline: false,
      toolbar_mode: 'wrap' as const
    }),
    [fullEditorInit]
  );

  const renderEditor = (mode: 'full' | 'canvas' = 'full') => (
    <Editor
      key={`${editorKey}-${mode}`}
      apiKey="no-api-key"
      licenseKey="gpl"
      tinymceScriptSrc="/tinymce/tinymce.min.js"
      value={value}
      disabled={false}
      init={mode === 'canvas' ? canvasEditorInit : fullEditorInit}
      onInit={(_evt, editor) => {
        editorRef.current = editor;
      }}
      onFocus={() => setSelectedElementId(elementId)}
      onEditorChange={(content) => {
        const nextValue = bindingChipsToTokens(content);
        const displayValue = tokensToBindingChips(
          nextValue,
          currentModel?.label
        );
        if (displayValue !== content) {
          editorRef.current?.setContent(displayValue);
        }
        contentRef.current = nextValue;
        setValue(displayValue);
        setIsLocked(Boolean(currentElement?.type === 'wysiwyg_basic' && hasParsley(nextValue)));
        debouncedUpdate.run(nextValue);
      }}
      onBlur={() => debouncedUpdate.flush()}
    />
  );

  const panelContent = (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-lg font-semibold text-foreground">WYSIWYG</p>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground hover:text-foreground"
            onClick={handleDuplicate}
            aria-label="Duplicate WYSIWYG"
          >
            <Copy className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground hover:text-red-500"
            onClick={handleDelete}
            aria-label="Delete WYSIWYG"
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>

      {isConnected && (
        <div className="space-y-2 rounded-md border border-emerald-200 bg-emerald-50/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <Label className="text-xs font-semibold text-emerald-800">Connected Content</Label>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 text-emerald-700 hover:text-emerald-900"
              onClick={handleDisconnect}
            >
              Disconnect
            </Button>
          </div>
          <p className="text-xs text-emerald-700">Connected to {bindingLabel}</p>
          {isLocked && (
            <p className="text-xs text-emerald-800/80">
              Disconnect content to edit this field.
            </p>
          )}
        </div>
      )}

      <PropertiesSection title="Styles">
        <SpacingControls
          values={inlineStyle}
          onChange={(key, value) => updateInlineStyleProperty(key, value)}
        />
      </PropertiesSection>

      <PropertiesSection title="Advanced styles">
        <div className="space-y-3">
          <ClassSelector
            id={`classes-${elementId}`}
            value={customClassName}
            onChange={(value) => {
              debouncedUpdate.flush();
              const content = contentRef.current ?? '';
              updateElementMeta({
                className: value,
                htmlString: buildHtmlString(content, { className: value })
              });
            }}
          />
          <StyleEditorDialog
            id={`style-${elementId}`}
            value={customStyle}
            hint="Inline CSS (e.g. max-width: 720px; margin: 0 auto;)"
            onApply={(nextStyle) => {
              const content = contentRef.current ?? '';
              updateElementMeta({
                inlineStyle: nextStyle,
                htmlString: buildHtmlString(content, { inlineStyle: nextStyle })
              });
            }}
          />
          <div>
            <Label
              htmlFor={`html-id-${elementId}`}
              className="text-xs mb-1 font-semibold"
            >
              ID
            </Label>
            <Input
              id={`html-id-${elementId}`}
              value={customId}
              onChange={(event) => {
                const nextId = event.target.value;
                const content = contentRef.current ?? '';
                updateElementMeta({
                  htmlId: nextId,
                  htmlString: buildHtmlString(content, { htmlId: nextId })
                });
              }}
            />
            <Label
              htmlFor={`html-id-${elementId}`}
              className="text-xs mt-1 text-muted-foreground"
            >
              Unique HTML ID
            </Label>
          </div>
        </div>
      </PropertiesSection>
    </div>
  );

  const mediaPanel = (
    <Dialog
      open={mediaOpen}
      onOpenChange={(nextOpen) => {
        setMediaOpen(nextOpen);
        if (!nextOpen) {
          replaceTargetRef.current = null;
          setPendingMediaContent('');
        }
      }}
    >
      <DialogContent
        className="max-w-3xl sm:max-w-3xl max-h-[85vh] overflow-hidden p-0"
        showCloseButton={false}
      >
        <input
          ref={mediaUploadInputRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={handleUploadMediaFile}
        />
        <MediaLibraryPicker
          kind="media"
          options={mediaOptions}
          selectedValue={pendingMediaContent}
          isLoading={mediaQuery.isLoading}
          isError={mediaQuery.isError}
          uploadPending={uploadMediaMutation.isPending}
          open={mediaOpen}
          onSelectedValueChange={setPendingMediaContent}
          onUploadClick={() => mediaUploadInputRef.current?.click()}
          onApply={handleApplyPendingMedia}
          onClose={() => {
            setMediaOpen(false);
            setPendingMediaContent('');
            replaceTargetRef.current = null;
          }}
        />
      </DialogContent>
    </Dialog>
  );

  if (mode === 'panel') {
    return (
      <div className="space-y-4">
        {panelContent}
        {mediaPanel}
      </div>
    );
  }

  return (
    <div
      className="relative"
      style={inlineStyle}
    >
      <div
        data-dnd-handle="true"
        className="absolute left-1/2 top-2 z-30 inline-flex h-9 -translate-x-1/2 items-center justify-center rounded-full border border-border/70 bg-background/95 px-3 text-muted-foreground shadow-sm backdrop-blur-sm cursor-grab active:cursor-grabbing touch-none select-none"
        aria-label="Drag WYSIWYG"
        title="Drag WYSIWYG"
      >
        <GripVertical className="size-4" />
      </div>
      {showSheet ? (
        <Sheet
          open={open}
          onOpenChange={setOpen}
          modal={isMobile}
        >
          <SheetTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute right-2 top-2 z-10 h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-transparent opacity-70 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
              aria-label="WYSIWYG settings"
            >
              <SlidersHorizontal className="size-3.5" />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="right"
            className={sheetPanelClass}
          >
            {panelContent}
          </SheetContent>
        </Sheet>
      ) : null}
      {isConnected && (
        <div className="pointer-events-none absolute left-2 top-2 z-10 flex max-w-[calc(100%-5rem)] items-start">
          <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 shadow-sm dark:bg-emerald-400/20 dark:text-emerald-200">
            {bindingLabel}
          </span>
        </div>
      )}
      <div className="min-h-[120px]">
        {renderEditor('canvas')}
      </div>
      {mediaPanel}
    </div>
  );
}
