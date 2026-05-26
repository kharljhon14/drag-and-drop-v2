import { ArrowUpRight, Braces, Copy, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useGetHeadtags } from '@/hooks/api/instance/use-get-headtags';
import { useCanvasSettings } from '@/hooks/api/settings/use-canvas-settings';
import { useCanvasSettingsDraft } from '@/hooks/api/settings/use-canvas-settings-draft';
import { usePreviewKey } from '@/hooks/api/settings/use-get-preview-key';
import { useSaveCanvasSettings } from '@/hooks/api/settings/use-save-canvas-settings';
import {
  getHeadtagKey,
  type HeadTagLike,
  isHeadtagEnabled,
  mergeHeadtags,
  parseHeadTagHtml,
  stripManagedGlobalHeadTags
} from '@/lib/headtag-utils';
import type { CanvasSettings } from '@/types/canvas-settings';

import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle
} from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  sheetPanelClass,
  SheetTitle,
  SheetTrigger
} from '../ui/sheet';
import { Textarea } from '../ui/textarea';

const emptySettings: CanvasSettings = {
  classLists: [],
  styleSheets: [],
  scripts: [],
  showSiteCSS: true,
  showSiteJS: true,
  showGlobalHeadTags: true,
  globalHeadTags: [],
  customHeadTags: ''
};

const buildSiteAssetUrl = (
  randomHash: string | undefined,
  previewKey: string | undefined,
  asset: 'css' | 'js'
) => {
  if (!randomHash || !previewKey) return undefined;
  return `https://${randomHash}-dev.webengine.zesty.io/site.${asset}?zpw=${previewKey}`;
};

const normalizeGlobalHeadTags = (tags: HeadTagLike[]): CanvasSettings['globalHeadTags'] =>
  tags.map((tag) => ({
    type: tag.type,
    attributes: tag.attributes ?? {},
    ...(tag.enabled === false ? { enabled: false } : {})
  }));

export function CanvasHeadtagsDialog() {
  const settingsQuery = useCanvasSettings();
  const headtagsQuery = useGetHeadtags();
  const saveMutation = useSaveCanvasSettings();
  const [open, setOpen] = useState(false);
  const [globalTagsOpen, setGlobalTagsOpen] = useState(false);
  const [draft, setDraft] = useState<CanvasSettings>(emptySettings);
  const [classInput, setClassInput] = useState('');
  const [classListOpen, setClassListOpen] = useState(false);
  const { currentInstance } = useCurrentInstance();
  const { previewKey } = usePreviewKey();
  const { setDraft: setDraftOverride, clearDraft } = useCanvasSettingsDraft();

  const globalHeadTags = useMemo(
    () =>
      normalizeGlobalHeadTags(mergeHeadtags(draft.globalHeadTags, headtagsQuery.data?.data ?? [])),
    [draft.globalHeadTags, headtagsQuery.data?.data]
  );

  const siteCssUrl = useMemo(
    () => buildSiteAssetUrl(currentInstance?.randomHash, previewKey, 'css'),
    [currentInstance?.randomHash, previewKey]
  );
  const siteJsUrl = useMemo(
    () => buildSiteAssetUrl(currentInstance?.randomHash, previewKey, 'js'),
    [currentInstance?.randomHash, previewKey]
  );

  const displayStyleSheets = useMemo(() => {
    const base = draft.styleSheets;
    if (!draft.showSiteCSS || !siteCssUrl) return base;
    if (base.some((sheet) => sheet.url === siteCssUrl)) return base;
    return [...base, { name: 'Site CSS', url: siteCssUrl }];
  }, [draft.styleSheets, draft.showSiteCSS, siteCssUrl]);

  const displayScripts = useMemo(() => {
    const base = draft.scripts;
    if (!draft.showSiteJS || !siteJsUrl) return base;
    if (base.some((script) => script.url === siteJsUrl)) return base;
    return [...base, { name: 'Site JS', url: siteJsUrl }];
  }, [draft.scripts, draft.showSiteJS, siteJsUrl]);

  const applyGlobalAssets = useCallback((settings: CanvasSettings) => {
    const baseCustomHeadTags = stripManagedGlobalHeadTags(settings.customHeadTags);
    return {
      ...settings,
      customHeadTags: baseCustomHeadTags
    };
  }, []);

  const resolvedSettings = useMemo(() => {
    if (!settingsQuery.isSuccess || !settingsQuery.data?.settings) return null;
    return applyGlobalAssets(settingsQuery.data.settings);
  }, [settingsQuery.isSuccess, settingsQuery.data?.settings, applyGlobalAssets]);

  useEffect(() => {
    if (!resolvedSettings || open) return;
    setDraft(resolvedSettings);
  }, [resolvedSettings, open]);

  const updateDraft = useCallback((updater: (prev: CanvasSettings) => CanvasSettings) => {
    setDraft((prev) => {
      const next = updater(prev);
      setDraftOverride(next);
      return next;
    });
  }, [setDraftOverride]);

  const isDirty = useMemo(() => {
    if (!resolvedSettings) return false;
    return JSON.stringify(resolvedSettings) !== JSON.stringify(draft);
  }, [resolvedSettings, draft]);

  const customHeadTagSummary = useMemo(
    () => parseHeadTagHtml(stripManagedGlobalHeadTags(draft.customHeadTags)),
    [draft.customHeadTags]
  );

  const normalizeClassTokens = (raw: string) =>
    raw
      .split(/[\s,]+/)
      .map((entry) => entry.trim())
      .filter(Boolean);

  const addClassTokens = useCallback(() => {
    const tokens = normalizeClassTokens(classInput);
    if (tokens.length === 0) return;
    updateDraft((prev) => {
      const existing = new Set(prev.classLists.map((entry) => entry.name));
      const next = [...prev.classLists];
      tokens.forEach((token) => {
        if (existing.has(token)) return;
        existing.add(token);
        next.push({ name: token });
      });
      return { ...prev, classLists: next };
    });
    setClassInput('');
  }, [classInput, updateDraft]);

  const toggleGlobalHeadtag = (tag: CanvasSettings['globalHeadTags'][number]) => {
    updateDraft((prev) => {
      const key = getHeadtagKey(tag);
      const next = [...prev.globalHeadTags];
      const index = next.findIndex((entry) => getHeadtagKey(entry) === key);
      const current = index >= 0
        ? next[index]
        : { type: tag.type, attributes: tag.attributes ?? {} };
      const enabled = isHeadtagEnabled(current);
      const updated = { ...current, enabled: !enabled };
      if (index >= 0) {
        next[index] = updated;
      } else {
        next.push(updated);
      }
      return { ...prev, globalHeadTags: next };
    });
  };

  const getHeadtagMeta = (tag: CanvasSettings['globalHeadTags'][number]) => {
    const type = tag.type?.toLowerCase() ?? '';
    if (type === 'link') {
      const rel = tag.attributes?.rel?.toLowerCase() ?? '';
      const href = tag.attributes?.href ?? '';
      const isStylesheet = rel === 'stylesheet';
      const isFont = isStylesheet && /fonts?|type=font/.test(href);
      return {
        kind: isFont ? 'Font' : isStylesheet ? 'Stylesheet' : 'Link',
        url: href,
        meta: rel ? `rel=${rel}` : ''
      };
    }
    if (type === 'script') {
      const src = tag.attributes?.src ?? '';
      const scriptType = tag.attributes?.type ?? '';
      return { kind: 'Script', url: src, meta: scriptType ? `type=${scriptType}` : '' };
    }
    if (type === 'style') {
      return {
        kind: 'Inline style',
        url: '',
        meta: 'Inline style tag',
        preview: tag.attributes?.content ?? ''
      };
    }
    return { kind: tag.type || 'Tag', url: tag.attributes?.href ?? tag.attributes?.src ?? '', meta: '' };
  };

  const copyToClipboard = useCallback(async (value: string) => {
    if (!value || typeof navigator === 'undefined') return;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } finally {
        document.body.removeChild(textarea);
      }
    }
  }, []);

  const handleSave = async () => {
    const pendingTokens = normalizeClassTokens(classInput);
    const nextClassLists =
      pendingTokens.length === 0
        ? draft.classLists
        : (() => {
            const existing = new Set(draft.classLists.map((entry) => entry.name));
            const merged = [...draft.classLists];
            pendingTokens.forEach((token) => {
              if (existing.has(token)) return;
              existing.add(token);
              merged.push({ name: token });
            });
            return merged;
          })();
    const nextDraft = pendingTokens.length === 0 ? draft : { ...draft, classLists: nextClassLists };
    if (pendingTokens.length > 0) {
      setDraft(nextDraft);
      setDraftOverride(nextDraft);
      setClassInput('');
    }
    // Persist canvas settings via views (/z/layouts/settings.json), matching app-freestyle.
    await saveMutation.save(nextDraft);
    setOpen(false);
  };

  const enabledGlobalCount = useMemo(
    () => globalHeadTags.filter(isHeadtagEnabled).length,
    [globalHeadTags]
  );

  const handleReset = () => {
    if (!resolvedSettings) return;
    setDraft(resolvedSettings);
    setDraftOverride(resolvedSettings);
    setClassInput('');
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleReset();
        if (nextOpen && resolvedSettings) {
          setDraft(resolvedSettings);
          setDraftOverride(resolvedSettings);
        }
        if (!nextOpen) {
          clearDraft();
        }
        setOpen(nextOpen);
      }}
    >
      <SheetTrigger asChild>
        <Button
          size="default"
          variant="secondary"
          className="rounded-full shadow-sm"
        >
          <Braces />
          <span className="hidden lg:inline">Head Tags</span>
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        className={`${sheetPanelClass} w-[min(96vw,720px)] sm:max-w-none`}
      >
        <SheetHeader className="mb-3">
          <SheetTitle className="text-lg">Canvas Head Tags</SheetTitle>
        </SheetHeader>
        <p className="text-xs text-muted-foreground mb-5">
          Manage global head tags and class list settings for the canvas preview.
        </p>

        <div className="space-y-5">
          <div className="space-y-2">
            <Label className="text-xs font-semibold">Include on canvas</Label>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={draft.showSiteCSS ? 'default' : 'outline'}
                aria-pressed={draft.showSiteCSS}
                onClick={() =>
                  updateDraft((prev) => ({ ...prev, showSiteCSS: !prev.showSiteCSS }))
                }
              >
                Site CSS
              </Button>
              <Button
                type="button"
                size="sm"
                variant={draft.showGlobalHeadTags ? 'default' : 'outline'}
                aria-pressed={draft.showGlobalHeadTags}
                onClick={() =>
                  updateDraft((prev) => {
                    const nextShow = !prev.showGlobalHeadTags;
                    return {
                      ...applyGlobalAssets({ ...prev, showGlobalHeadTags: nextShow })
                    };
                  })
                }
              >
                Global head tags
              </Button>
              <Button
                type="button"
                size="sm"
                variant={draft.showSiteJS ? 'default' : 'outline'}
                aria-pressed={draft.showSiteJS}
                onClick={() => updateDraft((prev) => ({ ...prev, showSiteJS: !prev.showSiteJS }))}
              >
                Site JS
              </Button>
              <Badge
                variant="secondary"
                className="bg-muted/60 text-muted-foreground"
              >
                Canvas scope
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Only <code className="font-mono">link</code> and <code className="font-mono">style</code>{' '}
              tags are scoped to the canvas. Script tags load inside the canvas container.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label className="text-xs font-semibold">Global head tags</Label>
                <p className="text-[11px] text-muted-foreground">
                  {enabledGlobalCount} of {globalHeadTags.length} enabled
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setGlobalTagsOpen(true)}
                disabled={globalHeadTags.length === 0}
              >
                Manage tags
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Disabled head tags are skipped during canvas injection; live output remains unchanged.
            </p>
          </div>

          <Dialog
            open={globalTagsOpen}
            onOpenChange={setGlobalTagsOpen}
          >
            <DialogContent className="w-[min(900px,94vw)] max-w-3xl max-h-[85vh] overflow-hidden">
              <DialogHeader>
                <DialogTitle>Global Head Tags</DialogTitle>
              </DialogHeader>
              <div className="mt-2 space-y-3 overflow-y-auto max-h-[70vh] pr-1">
                {globalHeadTags.length === 0 && (
                  <p className="text-xs text-muted-foreground">No global head tags found.</p>
                )}
                {globalHeadTags.map((tag, index) => {
                  const enabled = isHeadtagEnabled(tag);
                  const meta = getHeadtagMeta(tag);
                  return (
                    <div
                      key={`${getHeadtagKey(tag)}-${index}`}
                      className="rounded-lg border border-border/70 bg-background/70 px-3 py-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="secondary"
                              className="bg-muted/60 text-muted-foreground"
                            >
                              {meta.kind}
                            </Badge>
                            {meta.meta && (
                              <span className="text-[11px] text-muted-foreground">{meta.meta}</span>
                            )}
                          </div>
                          {meta.url ? (
                            <p
                              className="text-xs font-semibold text-foreground truncate"
                              title={meta.url}
                            >
                              {meta.url}
                            </p>
                          ) : (
                            <p className="text-xs text-muted-foreground">Inline tag</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {meta.url && (
                            <>
                              <Button
                                type="button"
                                size="icon-sm"
                                variant="ghost"
                                onClick={() => copyToClipboard(meta.url)}
                                aria-label="Copy URL"
                              >
                                <Copy className="size-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon-sm"
                                variant="ghost"
                                onClick={() => window.open(meta.url, '_blank', 'noopener,noreferrer')}
                                aria-label="Open URL"
                              >
                                <ArrowUpRight className="size-3.5" />
                              </Button>
                            </>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant={enabled ? 'default' : 'outline'}
                            onClick={() => toggleGlobalHeadtag(tag)}
                          >
                            {enabled ? 'On' : 'Off'}
                          </Button>
                        </div>
                      </div>
                      {meta.preview && (
                        <details className="mt-2 text-[11px] text-muted-foreground">
                          <summary className="cursor-pointer">Inline style preview</summary>
                          <pre className="mt-2 whitespace-pre-wrap rounded-md border border-border/70 bg-muted/40 p-2 text-[11px] text-muted-foreground">
                            {meta.preview}
                          </pre>
                        </details>
                      )}
                    </div>
                  );
                })}
              </div>
            </DialogContent>
          </Dialog>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <Label className="text-xs font-semibold">Class list settings</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setClassListOpen((prev) => !prev)}
              >
                {classListOpen ? 'Collapse' : 'Expand'}
              </Button>
            </div>
            {classListOpen && (
              <>
                <div className="flex items-center gap-2">
                  <Input
                    value={classInput}
                    placeholder="Add class names (e.g. btn-primary md:mt-4)"
                    className="h-9"
                    onChange={(event) => setClassInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ',') {
                        event.preventDefault();
                        addClassTokens();
                      }
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={addClassTokens}
                  >
                    Add
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {draft.classLists.map((entry, index) => (
                    <span
                      key={`${entry.name}-${index}`}
                      className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-muted/40 px-2 py-1 text-xs text-foreground"
                    >
                      {entry.name}
                      <button
                        type="button"
                        className="text-primary/80 transition-colors hover:text-primary"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            classLists: prev.classLists.filter((_, idx) => idx !== index)
                          }))
                        }
                        aria-label="Remove class"
                      >
                        x
                      </button>
                    </span>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Class selector suggestions come only from this list (saved in canvas settings).
                </p>
              </>
            )}
          </div>

          <div className="space-y-3">
            <Label className="text-xs font-semibold">Stylesheet CDN links</Label>
            <div className="space-y-2">
              {displayStyleSheets.map((sheet, index) => {
                const isAuto = sheet.url === siteCssUrl;
                return (
                  <div
                    key={`${sheet.url}-${index}`}
                    className="flex items-center gap-2"
                  >
                    <Input
                      value={sheet.name}
                      placeholder="Name"
                      className="h-9"
                      disabled={isAuto}
                      onChange={(event) => {
                        if (isAuto) return;
                        const value = event.target.value;
                        updateDraft((prev) => {
                          const next = [...prev.styleSheets];
                          next[index] = { ...next[index], name: value };
                          return { ...prev, styleSheets: next };
                        });
                      }}
                    />
                    <Input
                      value={sheet.url}
                      placeholder="https://cdn.example.com/styles.css"
                      className="h-9"
                      disabled={isAuto}
                      onChange={(event) => {
                        if (isAuto) return;
                        const value = event.target.value;
                        updateDraft((prev) => {
                          const next = [...prev.styleSheets];
                          next[index] = { ...next[index], url: value };
                          return { ...prev, styleSheets: next };
                        });
                      }}
                    />
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      disabled={isAuto}
                      onClick={() =>
                        updateDraft((prev) => ({
                          ...prev,
                          styleSheets: prev.styleSheets.filter((_, idx) => idx !== index)
                        }))
                      }
                    >
                      X
                    </Button>
                  </div>
                );
              })}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  updateDraft((prev) => ({
                    ...prev,
                    styleSheets: [...prev.styleSheets, { name: '', url: '' }]
                  }))
                }
              >
                Add stylesheet
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            <Label className="text-xs font-semibold">Script CDN links</Label>
            <div className="space-y-2">
              {displayScripts.map((script, index) => {
                const isAuto = script.url === siteJsUrl;
                return (
                  <div
                    key={`${script.url}-${index}`}
                    className="flex items-center gap-2"
                  >
                    <Input
                      value={script.name}
                      placeholder="Name"
                      className="h-9"
                      disabled={isAuto}
                      onChange={(event) => {
                        if (isAuto) return;
                        const value = event.target.value;
                        updateDraft((prev) => {
                          const next = [...prev.scripts];
                          next[index] = { ...next[index], name: value };
                          return { ...prev, scripts: next };
                        });
                      }}
                    />
                    <Input
                      value={script.url}
                      placeholder="https://cdn.example.com/script.js"
                      className="h-9"
                      disabled={isAuto}
                      onChange={(event) => {
                        if (isAuto) return;
                        const value = event.target.value;
                        updateDraft((prev) => {
                          const next = [...prev.scripts];
                          next[index] = { ...next[index], url: value };
                          return { ...prev, scripts: next };
                        });
                      }}
                    />
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      disabled={isAuto}
                      onClick={() =>
                        updateDraft((prev) => ({
                          ...prev,
                          scripts: prev.scripts.filter((_, idx) => idx !== index)
                        }))
                      }
                    >
                      X
                    </Button>
                  </div>
                );
              })}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  updateDraft((prev) => ({
                    ...prev,
                    scripts: [...prev.scripts, { name: '', url: '' }]
                  }))
                }
              >
                Add script
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold">Custom head tags</Label>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                onClick={handleReset}
                aria-label="Reset changes"
              >
                <RefreshCw />
              </Button>
            </div>
            <Textarea
              value={draft.customHeadTags}
              onChange={(event) =>
                updateDraft((prev) => ({ ...prev, customHeadTags: event.target.value }))
              }
              rows={10}
              placeholder={`<link rel="stylesheet" href="https://cdn.example.com/styles.css" />\n<style>\n  .hero { padding: 3rem; }\n</style>`}
              className="font-mono text-xs leading-relaxed"
            />
            {customHeadTagSummary.styleBlocks.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] text-muted-foreground">Inline style blocks</p>
                {customHeadTagSummary.styleBlocks.map((block, index) => (
                  <details
                    key={`inline-style-${index}`}
                    className="text-[11px] text-muted-foreground"
                  >
                    <summary className="cursor-pointer">
                      Inline style {index + 1}
                    </summary>
                    <pre className="mt-2 whitespace-pre-wrap rounded-md border border-border/70 bg-muted/40 p-2 text-[11px] text-muted-foreground">
                      {block}
                    </pre>
                  </details>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Paste head tags to scope styling into the canvas.
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleSave}
                disabled={!isDirty || saveMutation.isPending}
              >
                {saveMutation.isPending ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
