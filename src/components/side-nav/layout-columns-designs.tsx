import { useEffect, useMemo, useState } from 'react';

import { useGetlayouts } from '@/hooks/api/layouts/use-get-layouts';
import { useSaveLayouts } from '@/hooks/api/layouts/use-save-layouts';
import { useDraggableLayouts } from '@/hooks/drag-and-drop/use-draggable-layouts';
import { useLibrarySearch } from '@/hooks/use-library-search';
import { DEFAULT_LAYOUTS } from '@/lib/default-layouts';
import { cn } from '@/lib/utils';
import type { LayoutDefinition, LayoutsMap } from '@/types/layout';

import DraggableLayout from '../drag-and-drop/draggable-layout';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../ui/dialog';
import { HtmlCodeEditor } from '../ui/html-code-editor';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '../ui/select';
import { Separator } from '../ui/separator';
import { Skeleton } from '../ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';

const slugify = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');

const buildColumnsPreview = (rows: number[][]) => {
  const resolvedRows = rows.length > 0 ? rows : [[1, 1]];
  const rowsHtml = resolvedRows
    .map((widths) => {
      const template = widths.map((width) => `${Math.max(width, 1)}fr`).join(' ');
      const cells = widths
        .map(
          () => '<div style="background:#e2e8f0;height:36px;border-radius:6px"></div>'
        )
        .join('');
      return `<div style="display:grid;grid-template-columns:${template};gap:8px">${cells}</div>`;
    })
    .join('');
  if (resolvedRows.length === 1) return rowsHtml;
  return `<div style="display:grid;gap:8px">${rowsHtml}</div>`;
};

const MAX_COLUMNS = 12;

export default function LayoutColumnsAndDesigns() {
  const layoutsQuery = useGetlayouts();
  const saveLayouts = useSaveLayouts();
  const { columns, designs, setColumns, setDesigns } = useDraggableLayouts();
  const { query } = useLibrarySearch();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [layoutType, setLayoutType] = useState<'columns' | 'design'>('columns');
  const [name, setName] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [rowCount, setRowCount] = useState('1');
  const [rowLayouts, setRowLayouts] = useState<string[][]>([['1', '1']]);
  const [activeRowIndex, setActiveRowIndex] = useState(0);
  const [activeColumnIndex, setActiveColumnIndex] = useState(0);
  const [classes, setClasses] = useState('');
  const [designHtml, setDesignHtml] = useState('');
  const [designPreview, setDesignPreview] = useState('');
  const [error, setError] = useState<string | null>(null);
  const needle = query.trim().toLowerCase();

  const layoutsMap = useMemo<LayoutsMap>(
    () => layoutsQuery.data ?? DEFAULT_LAYOUTS,
    [layoutsQuery.data]
  );

  const filteredColumns = useMemo(
    () =>
      columns.filter(
        (layout) => !needle || layout.name.toLowerCase().includes(needle)
      ),
    [columns, needle]
  );
  const filteredDesigns = useMemo(
    () =>
      designs.filter(
        (layout) => !needle || layout.name.toLowerCase().includes(needle)
      ),
    [designs, needle]
  );
  const manageColumns = useMemo(
    () => Object.entries(layoutsMap).filter(([, layout]) => layout.type === 'columns'),
    [layoutsMap]
  );
  const manageDesigns = useMemo(
    () =>
      Object.entries(layoutsMap).filter(([, layout]) => layout.type !== 'columns'),
    [layoutsMap]
  );

  // Hydrate the draggable state when layouts load
  useEffect(() => {
    if (!layoutsQuery.isSuccess) return;

    const entries = Object.entries(layoutsQuery.data);

    const columnLayouts = entries
      .filter(([_key, item]) => item.type === 'columns')
      .map(([key, item]) => ({
        key,
        ...item
      }));

    const designLayouts = entries
      .filter(([_key, item]) => item.type !== 'columns')
      .map(([key, item]) => ({
        key,
        ...item,
        type: 'design' as const
      }));

    setColumns(columnLayouts);
    setDesigns(designLayouts);
  }, [layoutsQuery.isSuccess, layoutsQuery.data, setColumns, setDesigns]);

  const resetForm = () => {
    setLayoutType('columns');
    setName('');
    setKeyInput('');
    setRowCount('1');
    setRowLayouts([['1', '1']]);
    setActiveRowIndex(0);
    setActiveColumnIndex(0);
    setClasses('');
    setDesignHtml('');
    setDesignPreview('');
    setError(null);
  };

  const hydrateFromLayout = (key: string, layout: LayoutDefinition) => {
    setEditingKey(key);
    setLayoutType(layout.type === 'columns' ? 'columns' : 'design');
    setName(layout.name ?? '');
    setKeyInput(key);
    setClasses(layout.classes ?? '');
    if (layout.type === 'columns') {
      const baseColumns = layout.columns ?? [];
      const layoutRows = layout.rowLayouts?.length
        ? layout.rowLayouts.map((row) => row.columns.map((col) => String(col.width ?? '1')))
        : Array.from(
            { length: Math.max(1, Math.floor(layout.rows ?? 1)) },
            () =>
              baseColumns.length > 0
                ? baseColumns.map((col) => String(col.width ?? '1'))
                : ['1', '1']
          );
      const normalizedRows = layoutRows.length > 0 ? layoutRows : [['1', '1']];
      const clampedRows = normalizedRows.map((row) => row.slice(0, MAX_COLUMNS));
      setRowCount(String(clampedRows.length));
      setRowLayouts(clampedRows);
      setActiveRowIndex(0);
      setActiveColumnIndex(0);
      setDesignHtml('');
      setDesignPreview('');
    } else {
      setDesignHtml(layout.html ?? '');
      setDesignPreview(layout.preview ?? '');
    }
    setError(null);
  };

  useEffect(() => {
    const count = Number(rowCount);
    if (!Number.isFinite(count) || count < 1) return;
    const normalized = Math.floor(count);
    setRowLayouts((prev) => {
      if (prev.length === normalized) return prev;
      const fallback = prev[prev.length - 1] ?? ['1', '1'];
      const next = Array.from({ length: normalized }, (_, index) =>
        prev[index] ? [...prev[index]] : [...fallback]
      );
      return next.map((row) => row.slice(0, MAX_COLUMNS));
    });
  }, [rowCount]);

  useEffect(() => {
    if (rowLayouts.length === 0) return;
    setActiveRowIndex((prev) => Math.min(prev, rowLayouts.length - 1));
  }, [rowLayouts.length]);

  const activeRowWidths = useMemo(
    () => rowLayouts[activeRowIndex] ?? ['1', '1'],
    [activeRowIndex, rowLayouts]
  );

  useEffect(() => {
    if (activeRowWidths.length === 0) return;
    setActiveColumnIndex((prev) => Math.min(prev, activeRowWidths.length - 1));
  }, [activeRowWidths.length]);

  const normalizedColumnWidths = useMemo(
    () =>
      activeRowWidths.map((value) => {
        const parsed = Number(value);
        if (!Number.isFinite(parsed) || parsed <= 0) return 1;
        return parsed;
      }),
    [activeRowWidths]
  );

  const safeColumnIndex =
    normalizedColumnWidths.length > 0
      ? Math.min(activeColumnIndex, normalizedColumnWidths.length - 1)
      : 0;
  const activeColumnWidth = normalizedColumnWidths[safeColumnIndex] ?? 1;
  const activeColumnCount = activeRowWidths.length || 1;

  const updateActiveRowCount = (value: string) => {
    const count = Number(value);
    if (!Number.isFinite(count) || count < 1) return;
    const normalized = Math.min(MAX_COLUMNS, Math.floor(count));
    setRowLayouts((prev) =>
      prev.map((row, rowIndex) => {
        if (rowIndex !== activeRowIndex) return row;
        if (row.length === normalized) return row;
        if (row.length < normalized) {
          return [
            ...row,
            ...Array.from({ length: normalized - row.length }, () => '1')
          ];
        }
        return row.slice(0, normalized);
      })
    );
  };

  const updateColumnWidth = (index: number, nextValue: string) => {
    setRowLayouts((prev) =>
      prev.map((row, rowIndex) => {
        if (rowIndex !== activeRowIndex) return row;
        const next = [...row];
        next[index] = nextValue;
        return next;
      })
    );
  };

  const bumpColumnWidth = (index: number, delta: number) => {
    setRowLayouts((prev) =>
      prev.map((row, rowIndex) => {
        if (rowIndex !== activeRowIndex) return row;
        const next = [...row];
        const current = Number(next[index]) || 1;
        const updated = Math.max(1, Math.round(current + delta));
        next[index] = String(updated);
        return next;
      })
    );
  };

  const removeColumnAt = (index: number) => {
    setRowLayouts((prev) =>
      prev.map((row, rowIndex) => {
        if (rowIndex !== activeRowIndex) return row;
        if (row.length <= 1) return row;
        return row.filter((_, idx) => idx !== index);
      })
    );
    setActiveColumnIndex((prev) => {
      if (prev > index) return prev - 1;
      if (prev === index) return Math.max(0, prev - 1);
      return prev;
    });
  };

  const equalizeColumns = () => {
    setRowLayouts((prev) =>
      prev.map((row, rowIndex) =>
        rowIndex === activeRowIndex ? row.map(() => '1') : row
      )
    );
  };

  const handleCreate = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Name is required.');
      return;
    }

    const rawKey = keyInput.trim();
    const baseKey = rawKey || slugify(trimmedName);
    if (!baseKey) {
      setError('Key is required.');
      return;
    }

    if (!editingKey && rawKey && layoutsMap[baseKey]) {
      setError('Key already exists. Choose another.');
      return;
    }

    let finalKey = baseKey;
    if (!rawKey && !editingKey) {
      let suffix = 1;
      while (layoutsMap[finalKey]) {
        finalKey = `${baseKey}-${suffix}`;
        suffix += 1;
      }
    }

    if (editingKey) {
      finalKey = editingKey;
    }

    const normalizedRowLayouts = (rowLayouts.length > 0 ? rowLayouts : [['1', '1']]).map(
      (row) => {
        const sanitized = row.map((value) => {
          const parsed = Number(value);
          if (!Number.isFinite(parsed) || parsed <= 0) return 1;
          return parsed;
        });
        const clamped = sanitized.slice(0, MAX_COLUMNS);
        return clamped.length > 0 ? clamped : [1, 1];
      }
    );

    const baseLayout = editingKey ? layoutsMap[finalKey] : undefined;
    const baseColumns = baseLayout?.type === 'columns' ? baseLayout.columns ?? [] : [];
    const baseRowLayouts = baseLayout?.type === 'columns' ? baseLayout.rowLayouts ?? [] : [];

    const buildRowColumns = (widths: number[], rowIndex: number) => {
      const rowBase = baseRowLayouts[rowIndex]?.columns ?? baseColumns;
      const desiredCount = widths.length || rowBase.length || 2;
      return Array.from({ length: desiredCount }, (_, index) => {
        const fallback = rowBase[index] ?? baseColumns[index];
        const fallbackWidth = Number(fallback?.width ?? 1);
        const widthValue =
          widths[index] ?? (Number.isFinite(fallbackWidth) && fallbackWidth > 0 ? fallbackWidth : 1);
        return {
          width: String(widthValue),
          html: fallback?.html ?? '<div class="column">*</div>',
          classes: fallback?.classes ?? 'column',
          droppable: fallback?.droppable ?? true
        };
      });
    };

    const rowLayoutDefs = normalizedRowLayouts.map((row, rowIndex) => ({
      columns: buildRowColumns(row, rowIndex)
    }));
    const resolvedRows = Math.max(1, rowLayoutDefs.length);
    const primaryColumns = rowLayoutDefs[0]?.columns ?? buildRowColumns([1, 1], 0);

    const nextLayout: LayoutDefinition =
      layoutType === 'columns'
        ? {
            uid: finalKey,
            name: trimmedName,
            type: 'columns',
            classes: classes.trim() || 'row',
            html: baseLayout?.type === 'columns' ? baseLayout.html : '<div class="row">*</div>',
            preview: buildColumnsPreview(normalizedRowLayouts),
            droppable: false,
            rows: resolvedRows,
            columns: primaryColumns,
            rowLayouts: rowLayoutDefs
          }
        : {
            uid: finalKey,
            name: trimmedName,
            type: 'design',
            classes: classes.trim(),
            html: designHtml.trim() || baseLayout?.html || '<div>*</div>',
            preview:
              designPreview.trim()
              || designHtml.trim()
              || baseLayout?.preview
              || '<div>*</div>',
            droppable: false
          };

    const nextLayouts = {
      ...layoutsMap,
      [finalKey]: nextLayout
    };

    try {
      await saveLayouts.save(nextLayouts);
      setDialogOpen(false);
      setEditingKey(null);
      resetForm();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Failed to save layouts.');
    }
  };

  const handleDelete = async (key: string) => {
    const layout = layoutsMap[key];
    if (!layout) return;
    const confirmed = window.confirm(`Delete layout "${layout.name}"? This cannot be undone.`);
    if (!confirmed) return;

    const nextLayouts = { ...layoutsMap };
    delete nextLayouts[key];

    try {
      await saveLayouts.save(nextLayouts);
      if (editingKey === key) {
        setDialogOpen(false);
        setEditingKey(null);
        resetForm();
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Failed to delete layout.');
    }
  };

  if (layoutsQuery.isLoading) {
    return (
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">Layouts</p>
          <Button
            size="sm"
            variant="outline"
            disabled
          >
            Add Layout
          </Button>
        </div>
        <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground mb-2">Columns</p>

        <div className="grid grid-cols-2 gap-3">
          <div className="w-[140px]">
            <Skeleton className="h-[100px] bg-muted/40" />
          </div>
          <div className="w-[140px]">
            <Skeleton className="h-[100px] bg-muted/40" />
          </div>
          <div className="w-[140px]">
            <Skeleton className="h-[100px] bg-muted/40" />
          </div>
          <div className="w-[140px]">
            <Skeleton className="h-[100px] bg-muted/40" />
          </div>
          <div className="w-[140px]">
            <Skeleton className="h-[100px] bg-muted/40" />
          </div>
        </div>
      </div>
    );
  }

  if (layoutsQuery.isError) {
    return null;
  }

  if (layoutsQuery.isSuccess) {
    return (
      <>
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">Layouts</p>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                resetForm();
                setEditingKey(null);
                setDialogOpen(true);
              }}
            >
              Add Layout
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setManageOpen(true)}
            >
              Manage
            </Button>
          </div>
        </div>
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground mb-2">Columns</p>

          <div className="grid grid-cols-2 gap-3">
            {filteredColumns.map((item) => (
              <DraggableLayout
                key={item.id}
                layout={item}
              />
            ))}
            {filteredColumns.length === 0 && (
              <p className="col-span-2 text-xs text-muted-foreground italic">
                {needle ? 'No matching columns.' : 'No columns found.'}
              </p>
            )}
          </div>
        </div>
        <Separator className="my-6 bg-border/70" />

        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground mb-2">Designs</p>

          <div className="grid grid-cols-2 gap-3">
            {filteredDesigns.map((item) => (
              <DraggableLayout
                key={item.id}
                layout={item}
              />
            ))}
            {filteredDesigns.length === 0 && (
              <p className="col-span-2 text-xs text-muted-foreground italic">
                {needle ? 'No matching designs.' : 'No designs found.'}
              </p>
            )}
          </div>
        </div>
        <Dialog
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) {
              setEditingKey(null);
              resetForm();
            }
          }}
        >
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editingKey ? 'Edit layout preset' : 'Add layout preset'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid gap-2">
                <Label htmlFor="layout-type">Type</Label>
                <Select
                  value={layoutType}
                  onValueChange={(value) => setLayoutType(value as 'columns' | 'design')}
                >
                  <SelectTrigger id="layout-type">
                    <SelectValue placeholder="Choose type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="columns">Columns</SelectItem>
                    <SelectItem value="design">Design</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="layout-name">Name</Label>
                <Input
                  id="layout-name"
                  value={name}
                  placeholder="Example: 3 Columns - Equal"
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="layout-key">Key (optional)</Label>
                <Input
                  id="layout-key"
                  value={keyInput}
                  placeholder="example: 3columns"
                  onChange={(event) => setKeyInput(event.target.value)}
                  disabled={Boolean(editingKey)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="layout-classes">Classes</Label>
                <Input
                  id="layout-classes"
                  value={classes}
                  placeholder={layoutType === 'columns' ? 'row' : 'optional classes'}
                  onChange={(event) => setClasses(event.target.value)}
                />
              </div>
              {layoutType === 'columns' ? (
                <>
                  <div className="grid gap-2">
                    <Label htmlFor="layout-columns">
                      Column count (Row {activeRowIndex + 1})
                    </Label>
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        id="layout-columns"
                        value={String(activeColumnCount)}
                        onChange={(event) => updateActiveRowCount(event.target.value)}
                        className="h-9 w-28"
                        inputMode="numeric"
                        placeholder="e.g. 5"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={activeColumnCount >= MAX_COLUMNS}
                        onClick={() => {
                          if (activeColumnCount >= MAX_COLUMNS) return;
                          setRowLayouts((prev) =>
                            prev.map((row, rowIndex) => {
                              if (rowIndex !== activeRowIndex) return row;
                              return [...row, '1'];
                            })
                          );
                          setActiveColumnIndex(activeColumnCount);
                        }}
                      >
                        Add column
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground hover:text-foreground"
                        disabled={activeColumnCount <= 1}
                        onClick={() => removeColumnAt(safeColumnIndex)}
                      >
                        Remove selected
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground hover:text-foreground"
                        onClick={equalizeColumns}
                      >
                        Equalize
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Column changes apply to the selected row (max {MAX_COLUMNS}).
                    </p>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="layout-rows">Rows</Label>
                    <Input
                      id="layout-rows"
                      value={rowCount}
                      onChange={(event) => setRowCount(event.target.value)}
                      className="h-9 w-28"
                      inputMode="numeric"
                      placeholder="e.g. 2"
                    />
                    <p className="text-xs text-muted-foreground">
                      Each row can have its own column layout.
                    </p>
                  </div>
                  <div className="grid gap-2">
                    <Label>Column layout editor</Label>
                    <div className="rounded-xl border border-border/70 bg-muted/30 p-3 space-y-3">
                      {rowLayouts.length > 1 && (
                        <div className="flex flex-wrap gap-2">
                          {rowLayouts.map((row, index) => (
                            <Button
                              key={`row-tab-${index + 1}`}
                              type="button"
                              size="sm"
                              variant={index === activeRowIndex ? 'secondary' : 'outline'}
                              onClick={() => setActiveRowIndex(index)}
                            >
                              Row {index + 1} · {row.length} cols
                            </Button>
                          ))}
                        </div>
                      )}
                      <div className="flex h-20 gap-2">
                        {normalizedColumnWidths.map((width, index) => (
                          <button
                            key={`col-preview-${index + 1}`}
                            type="button"
                            onClick={() => setActiveColumnIndex(index)}
                            className={cn(
                              'relative flex min-w-[44px] items-center justify-center rounded-lg border text-xs font-semibold transition',
                              index === safeColumnIndex
                                ? 'border-primary/55 bg-primary/12 text-primary shadow-sm'
                                : 'border-border/70 bg-background text-muted-foreground hover:border-primary/40 hover:bg-primary/5'
                            )}
                            style={{ flex: `${width} 1 0%` }}
                          >
                            <span>{width}fr</span>
                            <span className="absolute bottom-1 right-1 text-[10px] text-muted-foreground">
                              {index + 1}
                            </span>
                          </button>
                        ))}
                      </div>
                      <div className="grid gap-3 sm:grid-cols-[1.1fr_1fr]">
                        <div className="space-y-2">
                          <Label className="text-xs text-muted-foreground">
                            Selected column
                          </Label>
                          <div className="rounded-md border border-border/70 bg-background px-3 py-2 text-sm font-semibold">
                            Column {safeColumnIndex + 1}
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Label className="text-xs text-muted-foreground">Width (fr)</Label>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-sm"
                              onClick={() => bumpColumnWidth(safeColumnIndex, -1)}
                              disabled={activeColumnWidth <= 1}
                            >
                              -
                            </Button>
                            <Input
                              value={activeRowWidths[safeColumnIndex] ?? ''}
                              onChange={(event) =>
                                updateColumnWidth(safeColumnIndex, event.target.value)
                              }
                              className="h-9 w-20"
                              inputMode="numeric"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-sm"
                              onClick={() => bumpColumnWidth(safeColumnIndex, 1)}
                            >
                              +
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Click a column to edit its width. Widths are relative (e.g. 1 / 2 / 3).
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid gap-2">
                    <Label htmlFor="layout-html">
                      HTML
                    </Label>
                    <HtmlCodeEditor
                      value={designHtml}
                      onChange={setDesignHtml}
                      height="220px"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="layout-preview">Preview HTML (optional)</Label>
                    <HtmlCodeEditor
                      value={designPreview}
                      onChange={setDesignPreview}
                      height="160px"
                    />
                  </div>
                </>
              )}
              {error && <p className="text-sm text-red-600">{error}</p>}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleCreate}
                disabled={saveLayouts.isPending}
              >
                {saveLayouts.isPending ? 'Saving...' : 'Save layout'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog
          open={manageOpen}
          onOpenChange={setManageOpen}
        >
          <DialogContent className="sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle>Manage layouts</DialogTitle>
              <DialogDescription>Edit or delete existing layout presets.</DialogDescription>
            </DialogHeader>
            <Tabs
              defaultValue="columns"
              className="w-full"
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="columns">Columns ({manageColumns.length})</TabsTrigger>
                <TabsTrigger value="designs">Designs ({manageDesigns.length})</TabsTrigger>
              </TabsList>
              <TabsContent value="columns">
                <div className="max-h-[60vh] overflow-y-auto space-y-3 pr-1">
                  {manageColumns.length === 0 && (
                    <p className="text-sm text-muted-foreground">No column layouts found.</p>
                  )}
                  {manageColumns.map(([key, layout]) => (
                    <div
                      key={key}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/70 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-foreground">{layout.name}</div>
                        <div className="text-xs text-muted-foreground">
                          key: {key}
                          {layout.type === 'columns' && layout.columns
                            ? ` · ${layout.columns.length} cols`
                            : ''}
                          {layout.type === 'columns'
                            && (layout.rowLayouts?.length ?? layout.rows ?? 1) > 1
                            ? ` · ${layout.rowLayouts?.length ?? layout.rows ?? 1} rows`
                            : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            hydrateFromLayout(key, layout);
                            setManageOpen(false);
                            setDialogOpen(true);
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-600 hover:text-red-700"
                          onClick={() => handleDelete(key)}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </TabsContent>
              <TabsContent value="designs">
                <div className="max-h-[60vh] overflow-y-auto space-y-3 pr-1">
                  {manageDesigns.length === 0 && (
                    <p className="text-sm text-muted-foreground">No design layouts found.</p>
                  )}
                  {manageDesigns.map(([key, layout]) => (
                    <div
                      key={key}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/70 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-foreground">{layout.name}</div>
                        <div className="text-xs text-muted-foreground">key: {key}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            hydrateFromLayout(key, layout);
                            setManageOpen(false);
                            setDialogOpen(true);
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-600 hover:text-red-700"
                          onClick={() => handleDelete(key)}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </TabsContent>
            </Tabs>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setManageOpen(false)}
              >
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return null;
}
