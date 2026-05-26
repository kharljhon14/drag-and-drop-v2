import { Copy, SlidersHorizontal, Trash2 } from 'lucide-react';
import {
  cloneElement,
  type CSSProperties,
  isValidElement,
  type MouseEvent,
  type PointerEvent,
  type PropsWithChildren,
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useState
} from 'react';

import type { DataElement } from '@/const';
import { useStyleVariableColors } from '@/hooks/api/settings/use-style-variable-colors';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { useColumnSelection } from '@/hooks/drag-and-drop/use-column-selection';
import { useSelectedElement } from '@/hooks/drag-and-drop/use-selected-element';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { parseInlineStyle } from '@/lib/inline-style';
import type { LayoutDefinition } from '@/types/layout';

import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { PropertiesSection } from '../ui/properties-section';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '../ui/select';
import {
  Sheet,
  SheetContent,
  sheetPanelClass,
  SheetTrigger
} from '../ui/sheet';
import { StyleEditorDialog } from '../ui/style-editor-dialog';
import ClassSelector from './class-selector';
import SpacingControls from './spacing-controls';

interface Props extends PropsWithChildren {
  elementId: string;
  label?: string;
  mode?: 'canvas' | 'panel';
}

const toKebabCase = (value: string) => value.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);

const buildInlineStyleString = (style: Record<string, string | number>) =>
  Object.entries(style)
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
    .map(([key, value]) => {
      const cssKey = key.startsWith('--') ? key : toKebabCase(key);
      return `${cssKey}:${String(value).trim()}`;
    })
    .join(';');

const ensureColumnSettings = (settings: DataElement['columnSettings'], count: number) => {
  const next = settings ? settings.map((setting) => ({ ...setting })) : [];
  while (next.length < count) next.push({});
  return next;
};

const EMPTY_COLOR_OPTIONS: Array<{ value: string; label: string; name: string; zuid: string }> = [];
const DEFAULT_TEXT_COLOR = '#1c1b1f';

export function ColumnsPopover({
  elementId,
  label = 'Columns',
  children,
  mode = 'canvas'
}: Props) {
  const setCanvasElements = useCanvasElements((state) => state.setCanvasElements);
  const setSelectedElementId = useSelectedElement((state) => state.setSelectedElementId);
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const showSheet = mode === 'canvas' && isMobile;

  const currentElement = useCanvasElements(
    useCallback(
      (state) => state.canvasElements.find((item) => item.id === elementId),
      [elementId]
    )
  );
  const customClasses = currentElement?.obj.className ?? currentElement?.classes ?? '';
  const customStyle = currentElement?.obj.inlineStyle ?? '';
  const customId = currentElement?.obj.htmlId ?? '';
  const styleVariableColors = useStyleVariableColors();
  const rowStyle = useMemo(() => parseInlineStyle(customStyle), [customStyle]);
  const { selectedColumnsElementId, selectedColumnIndex, setSelection } = useColumnSelection();
  const columnSettings = useMemo(
    () => currentElement?.columnSettings ?? [],
    [currentElement?.columnSettings]
  );
  const fallbackColumnCount = useMemo(() => {
    if (!currentElement || !isValidElement(currentElement.obj.html)) return 0;
    const layoutProps = currentElement.obj.html.props as {
      layout?: LayoutDefinition;
      rowIndex?: number;
    };
    const layout = layoutProps.layout;
    const rowIndex = currentElement.layoutRowIndex ?? layoutProps.rowIndex ?? 0;
    const rowLayouts = layout?.rowLayouts ?? [];
    if (rowLayouts.length > 0) {
      return rowLayouts[rowIndex]?.columns?.length ?? rowLayouts[0]?.columns?.length ?? 0;
    }
    return layout?.columns?.length ?? 0;
  }, [currentElement]);
  const columnCount = fallbackColumnCount || columnSettings.length;
  const resolvedColumnSettings = useMemo(
    () =>
      columnCount > 0
        ? ensureColumnSettings(columnSettings.slice(0, columnCount), columnCount)
        : [],
    [columnSettings, columnCount]
  );
  const [activeColumnIndex, setActiveColumnIndex] = useState(0);

  useEffect(() => {
    if (selectedColumnsElementId !== elementId || selectedColumnIndex === null) return;
    setActiveColumnIndex(selectedColumnIndex);
  }, [selectedColumnsElementId, selectedColumnIndex, elementId]);

  useEffect(() => {
    if (columnCount === 0) return;
    setActiveColumnIndex((prev) => Math.min(prev, columnCount - 1));
  }, [columnCount]);

  const safeColumnIndex = columnCount > 0 ? Math.min(activeColumnIndex, columnCount - 1) : 0;
  const activeColumn = resolvedColumnSettings[safeColumnIndex] ?? {};
  const activeColumnStyle = useMemo(
    () => parseInlineStyle(activeColumn.inlineStyle ?? ''),
    [activeColumn.inlineStyle]
  );
  const textColorValue =
    typeof activeColumnStyle.color === 'string' ? activeColumnStyle.color : '';
  const bgColorValue =
    typeof activeColumnStyle.backgroundColor === 'string'
      ? activeColumnStyle.backgroundColor
      : '';
  const colorOptions = styleVariableColors.data ?? EMPTY_COLOR_OPTIONS;
  const textColorOptions = useMemo(
    () => colorOptions.filter((option) => option.value !== DEFAULT_TEXT_COLOR),
    [colorOptions]
  );
  const colorLabelByValue = useMemo(
    () =>
      colorOptions.reduce<Record<string, string>>((acc, option) => {
        acc[option.value] = option.label;
        return acc;
      }, {}),
    [colorOptions]
  );
  const availableColorValues = useMemo(
    () => new Set(colorOptions.map((option) => option.value)),
    [colorOptions]
  );
  const rowBgColorValue =
    typeof rowStyle.backgroundColor === 'string' ? rowStyle.backgroundColor : '';
  const rowTextColorValue = typeof rowStyle.color === 'string' ? rowStyle.color : '';
  const rowTextColorSelectValue =
    rowTextColorValue && availableColorValues.has(rowTextColorValue.toLowerCase())
      ? rowTextColorValue.toLowerCase()
      : DEFAULT_TEXT_COLOR;
  const rowBgColorSelectValue =
    rowBgColorValue && availableColorValues.has(rowBgColorValue.toLowerCase())
      ? rowBgColorValue.toLowerCase()
      : 'default';
  const textColorSelectValue =
    textColorValue && availableColorValues.has(textColorValue.toLowerCase())
      ? textColorValue.toLowerCase()
      : DEFAULT_TEXT_COLOR;
  const bgColorSelectValue =
    bgColorValue && availableColorValues.has(bgColorValue.toLowerCase())
      ? bgColorValue.toLowerCase()
      : 'default';
  const hasColorOptions = colorOptions.length > 0;
  const isColorLoading = styleVariableColors.isLoading;

  const updateColumnSettings = useCallback(
    (index: number, updates: { classes?: string; inlineStyle?: string; htmlId?: string }) => {
      if (columnCount === 0) return;
      setCanvasElements((items) =>
        items.map((item) => {
          if (item.id !== elementId) return item;
          const nextSettings = ensureColumnSettings(item.columnSettings, columnCount);
          nextSettings[index] = { ...nextSettings[index], ...updates };
          return { ...item, columnSettings: nextSettings };
        })
      );
    },
    [columnCount, elementId, setCanvasElements]
  );

  const handleColumnSelect = (value: string) => {
    const nextIndex = Number(value);
    if (Number.isNaN(nextIndex)) return;
    setActiveColumnIndex(nextIndex);
    setSelection(elementId, nextIndex);
  };

  const handleColumnClassesChange = useCallback(
    (value: string) => {
      updateColumnSettings(safeColumnIndex, { classes: value });
    },
    [safeColumnIndex, updateColumnSettings]
  );

  const handleColumnIdChange = useCallback(
    (value: string) => {
      updateColumnSettings(safeColumnIndex, { htmlId: value });
    },
    [safeColumnIndex, updateColumnSettings]
  );

  const handleColumnStyleChange = useCallback(
    (key: keyof CSSProperties, value: string) => {
      const nextStyle = { ...activeColumnStyle } as Record<string, string | number>;
      if (value) {
        nextStyle[key] = value;
      } else {
        delete nextStyle[key];
      }
      const inlineStyle = buildInlineStyleString(nextStyle);
      updateColumnSettings(safeColumnIndex, { inlineStyle });
    },
    [activeColumnStyle, safeColumnIndex, updateColumnSettings]
  );

  const handleRowStyleChange = useCallback(
    (key: 'color' | 'backgroundColor', value: string) => {
      const nextStyle = { ...rowStyle } as Record<string, string | number>;
      if (key === 'backgroundColor' && value === 'default') {
        delete nextStyle.backgroundColor;
      } else {
        nextStyle[key] = value;
      }
      const inlineStyle = buildInlineStyleString(nextStyle);
      setCanvasElements((items) =>
        items.map((item) =>
          item.id === elementId ? { ...item, obj: { ...item.obj, inlineStyle } } : item
        )
      );
    },
    [rowStyle, setCanvasElements, elementId]
  );

  const deleteColumnAndChildren = () => {
    setCanvasElements((items) =>
      items.filter(
        (item) =>
          item.id !== elementId &&
          !(item.parentColumnId && item.parentColumnId.startsWith(`${elementId}-`))
      )
    );
  };

  const createClonedItem = (
    item: DataElement,
    newId: string,
    newParentId: string | undefined,
    newInstanceKey?: string
  ) => {
    const clonedSettings = item.columnSettings
      ? item.columnSettings.map((setting) => ({ ...setting }))
      : undefined;
    const cloned: DataElement = {
      ...item,
      id: newId,
      parentColumnId: newParentId,
      columnSettings: clonedSettings,
      instanceKey:
        item.type === 'columns' ? (newInstanceKey ?? item.instanceKey ?? newId) : item.instanceKey
    };

    if (item.type === 'columns' && isValidElement(item.obj.html)) {
      const htmlElement = item.obj.html as ReactElement<Record<string, unknown>>;
      cloned.obj = {
        ...item.obj,
        html: cloneElement(htmlElement, {
          elementId: newId,
          instanceKey: newInstanceKey ?? newId,
          columnKeys: undefined
        })
      };
    }

    return cloned;
  };

  const copyColumnWithChildren = () => {
    setCanvasElements((items) => {
      const source = items.find((item) => item.id === elementId);
      if (!source) return items;

      const timestamp = Date.now();
      const makeId = (base: string) =>
        `${base}-copy-${timestamp}-${Math.floor(Math.random() * 1000)}`;

      const sourceInstanceKey = source.instanceKey ?? source.id;
      const newInstanceKey = makeId(sourceInstanceKey);

      const newRootId = makeId(source.id);

      const newItems: DataElement[] = [];
      const copiedIds = new Set<string>();

      const instanceKeyMap = new Map<string, string>();
      instanceKeyMap.set(sourceInstanceKey, newInstanceKey);

      const remapParentId = (parentId?: string) => {
        if (!parentId) return parentId;
        let nextParent = parentId;
        instanceKeyMap.forEach((newKey, oldKey) => {
          nextParent = nextParent.replace(oldKey, newKey);
        });
        return nextParent;
      };

      const shouldCopy = (item: DataElement) => {
        if (!item.parentColumnId) return false;
        for (const oldKey of instanceKeyMap.keys()) {
          if (item.parentColumnId.includes(oldKey)) return true;
        }
        return false;
      };

      newItems.push(
        createClonedItem(source, newRootId, remapParentId(source.parentColumnId), newInstanceKey)
      );
      copiedIds.add(source.id);

      let added = true;
      while (added) {
        added = false;
        for (const item of items) {
          if (copiedIds.has(item.id)) continue;
          if (!shouldCopy(item)) continue;

          const newParentId = remapParentId(item.parentColumnId);
          const newItemId = makeId(item.id);
          let newChildInstance: string | undefined;
          if (item.type === 'columns') {
            const oldInstance = item.instanceKey ?? item.id;
            newChildInstance = makeId(oldInstance);
            instanceKeyMap.set(oldInstance, newChildInstance);
          }
          const cloned = createClonedItem(item, newItemId, newParentId, newChildInstance);
          newItems.push(cloned);
          copiedIds.add(item.id);

          added = true;
        }
      }

      return [...items, ...newItems];
    });
  };

  const panelContent = (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-lg font-semibold text-foreground">{label}</p>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={copyColumnWithChildren}
          >
            <Copy />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="hover:text-red-500"
            onClick={deleteColumnAndChildren}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
      <PropertiesSection title="Styles">
        <div className="space-y-3">
          <ClassSelector
            id={`classes-${elementId}`}
            value={customClasses}
            onChange={(value) => {
              setCanvasElements((items) =>
                items.map((item) =>
                  item.id === elementId
                    ? { ...item, classes: value, obj: { ...item.obj, className: value } }
                    : item
                )
              );
            }}
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs mb-1 text-muted-foreground">Text Color</Label>
              <Select
                value={rowTextColorSelectValue}
                onValueChange={(value) => handleRowStyleChange('color', value)}
                disabled={isColorLoading || !hasColorOptions}
              >
                <SelectTrigger className="w-full">
                  <SelectValue
                    className="w-full"
                    placeholder={isColorLoading ? 'Loading colors...' : 'Select color'}
                  >
                    {rowTextColorSelectValue === DEFAULT_TEXT_COLOR
                      ? 'Default'
                      : colorLabelByValue[rowTextColorSelectValue]}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={DEFAULT_TEXT_COLOR}>Default</SelectItem>
                  {textColorOptions.map((option) => (
                    <SelectItem
                      key={`row-text-${option.zuid || `${option.name}-${option.value}`}`}
                      value={option.value}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="inline-flex size-3 rounded-sm border border-border/70"
                          style={{ backgroundColor: option.value }}
                        />
                        <span>{option.label}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs mb-1 text-muted-foreground">Background Color</Label>
              <Select
                value={rowBgColorSelectValue}
                onValueChange={(value) => handleRowStyleChange('backgroundColor', value)}
                disabled={isColorLoading || !hasColorOptions}
              >
                <SelectTrigger className="w-full">
                  <SelectValue
                    className="w-full"
                    placeholder={isColorLoading ? 'Loading colors...' : 'Select color'}
                  >
                    {rowBgColorSelectValue === 'default'
                      ? 'Default'
                      : colorLabelByValue[rowBgColorSelectValue]}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">Default</SelectItem>
                  {colorOptions.map((option) => (
                    <SelectItem
                      key={`row-bg-${option.zuid || `${option.name}-${option.value}`}`}
                      value={option.value}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="inline-flex size-3 rounded-sm border border-border/70"
                          style={{ backgroundColor: option.value }}
                        />
                        <span>{option.label}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <StyleEditorDialog
            id={`style-${elementId}`}
            value={customStyle}
            hint="Inline CSS (e.g. background: #f5f5f5; padding: 16px;)"
            onApply={(nextStyle) => {
              setCanvasElements((items) =>
                items.map((item) =>
                  item.id === elementId
                    ? { ...item, obj: { ...item.obj, inlineStyle: nextStyle } }
                    : item
                )
              );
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
                const value = event.target.value;
                setCanvasElements((items) =>
                  items.map((item) =>
                    item.id === elementId
                      ? { ...item, obj: { ...item.obj, htmlId: value } }
                      : item
                  )
                );
              }}
            />
            <Label
              htmlFor={`html-id-${elementId}`}
              className="text-xs mt-1 text-muted-foreground"
            >
              Unique HTML ID for this column group
            </Label>
          </div>
        </div>
      </PropertiesSection>

      {columnCount > 0 && (
        <PropertiesSection title="Advanced styles">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold">
                Column {safeColumnIndex + 1} of {columnCount}
              </Label>
              {columnCount > 1 && (
                <Select
                  value={String(safeColumnIndex)}
                  onValueChange={handleColumnSelect}
                >
                  <SelectTrigger className="h-8 w-32 text-xs">
                    <SelectValue placeholder="Pick column" />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: columnCount }).map((_, index) => (
                      <SelectItem
                        key={`column-select-${index}`}
                        value={String(index)}
                      >
                        Column {index + 1}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <ClassSelector
              id={`column-classes-${elementId}-${safeColumnIndex}`}
              value={activeColumn.classes ?? ''}
              onChange={handleColumnClassesChange}
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs mb-1 text-muted-foreground">Text Color</Label>
                <Select
                  value={textColorSelectValue}
                  onValueChange={(value) => handleColumnStyleChange('color', value)}
                  disabled={isColorLoading || !hasColorOptions}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue
                      className="w-full"
                      placeholder={isColorLoading ? 'Loading colors...' : 'Select color'}
                    >
                      {textColorSelectValue === DEFAULT_TEXT_COLOR
                        ? 'Default'
                        : colorLabelByValue[textColorSelectValue]}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={DEFAULT_TEXT_COLOR}>Default</SelectItem>
                    {textColorOptions.map((option) => (
                      <SelectItem
                        key={`text-${option.zuid || `${option.name}-${option.value}`}`}
                        value={option.value}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className="inline-flex size-3 rounded-sm border border-border/70"
                            style={{ backgroundColor: option.value }}
                          />
                          <span>{option.label}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs mb-1 text-muted-foreground">Background Color</Label>
                <Select
                  value={bgColorSelectValue}
                  onValueChange={(value) =>
                    handleColumnStyleChange('backgroundColor', value === 'default' ? '' : value)
                  }
                  disabled={isColorLoading || !hasColorOptions}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue
                      className="w-full"
                      placeholder={isColorLoading ? 'Loading colors...' : 'Select color'}
                    >
                      {bgColorSelectValue === 'default'
                        ? 'Default'
                        : colorLabelByValue[bgColorSelectValue]}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">Default</SelectItem>
                    {colorOptions.map((option) => (
                      <SelectItem
                        key={`bg-${option.zuid || `${option.name}-${option.value}`}`}
                        value={option.value}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className="inline-flex size-3 rounded-sm border border-border/70"
                            style={{ backgroundColor: option.value }}
                          />
                          <span>{option.label}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <SpacingControls
              values={activeColumnStyle}
              onChange={handleColumnStyleChange}
            />

            <div>
              <Label
                htmlFor={`column-id-${elementId}-${safeColumnIndex}`}
                className="text-xs mb-1 font-semibold"
              >
                ID
              </Label>
              <Input
                id={`column-id-${elementId}-${safeColumnIndex}`}
                value={activeColumn.htmlId ?? ''}
                onChange={(event) => handleColumnIdChange(event.target.value)}
              />
              <Label className="text-xs mt-1 text-muted-foreground">
                Unique HTML ID for this specific column
              </Label>
            </div>
          </div>
        </PropertiesSection>
      )}
      <p className="text-xs text-muted-foreground">
        Delete removes the column block and any content inside its columns.
      </p>
    </div>
  );

  if (mode === 'panel') {
    return panelContent;
  }

  const handleSettingsClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setSelectedElementId(elementId);
  };

  const handleSettingsPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  };

  const canvasContent = (
    <div className="relative canvas-control-group">
      <div>{children}</div>

      <div className="absolute right-2 top-2 z-20 pointer-events-none canvas-control">
        {showSheet ? (
          <SheetTrigger asChild>
            <Button
              size="icon-sm"
              variant="ghost"
              className="pointer-events-auto h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-transparent"
              aria-label={`Edit ${label}`}
              onClick={handleSettingsClick}
              onPointerDown={handleSettingsPointerDown}
              data-dnd-no-drag="true"
            >
              <SlidersHorizontal className="size-3.5" />
            </Button>
          </SheetTrigger>
        ) : (
          <Button
            size="icon-sm"
            variant="ghost"
            className="pointer-events-auto h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-transparent"
            aria-label={`Select ${label}`}
            onClick={handleSettingsClick}
            onPointerDown={handleSettingsPointerDown}
            data-dnd-no-drag="true"
          >
            <SlidersHorizontal className="size-3.5" />
          </Button>
        )}
      </div>
    </div>
  );

  if (!showSheet) {
    return canvasContent;
  }

  return (
    <Sheet
      open={open}
      onOpenChange={setOpen}
      modal={isMobile}
    >
      {canvasContent}
      <SheetContent
        side="right"
        className={sheetPanelClass}
      >
        {panelContent}
      </SheetContent>
    </Sheet>
  );
}
