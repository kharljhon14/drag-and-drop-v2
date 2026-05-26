import { Eye } from 'lucide-react';
import { create } from 'zustand';

import { ColumnElement } from '@/components/drag-and-drop/column-element';
import type { DataElement } from '@/const';
import type { LayoutDefinition } from '@/types/layout';

const extractInlineStyle = (html?: string) => {
  if (!html) return '';
  const match = html.match(/\sstyle=["']([^"']*)["']/i);
  return match?.[1] ?? '';
};

const extractHtmlId = (html?: string) => {
  if (!html) return '';
  const match = html.match(/\sid=["']([^"']*)["']/i);
  return match?.[1] ?? '';
};

const buildColumnsPreview = (layout: LayoutDefinition) => {
  const rowLayouts = layout.rowLayouts ?? [];
  const columns = layout.columns ?? [];
  if (rowLayouts.length === 0 && columns.length === 0) {
    return layout.preview || layout.html || '';
  }
  const resolvedRows =
    rowLayouts.length > 0
      ? rowLayouts.map((row) => row.columns)
      : Array.from(
          { length: Math.max(1, Math.floor(layout.rows ?? 1)) },
          () => columns
        );
  const rowsHtml = resolvedRows
    .map((rowColumns) => {
      const cells = rowColumns
        .map((column) => {
          const width = Number(column.width) || 1;
          return `<div style="flex:${width}"><div></div></div>`;
        })
        .join('');
      return `<div style="display:flex;gap:8px;height:100%">${cells}</div>`;
    })
    .join('');
  return resolvedRows.length > 1
    ? `<div style="display:flex;flex-direction:column;gap:8px;height:100%">${rowsHtml}</div>`
    : rowsHtml;
};

export interface LayoutsState {
  columns: DataElement[];
  designs: DataElement[];
  setColumns: (columns: Array<LayoutDefinition & { key?: string }>) => void;
  setDesigns: (designs: Array<LayoutDefinition & { key?: string }>) => void;
}

export const useDraggableLayouts = create<LayoutsState>((set) => ({
  columns: [],
  designs: [],

  setColumns: (layoutDefs) =>
    set(() => {
      const mappedColumns: DataElement[] = layoutDefs.map((layout) => {
        const layoutKey = layout.key ?? layout.uid;
        const previewHtml = buildColumnsPreview(layout);
        const baseColumns = layout.rowLayouts?.[0]?.columns ?? layout.columns ?? [];
        const columnSettings = baseColumns.map((column) => ({
          classes: column.classes ?? '',
          inlineStyle: extractInlineStyle(column.html),
          htmlId: extractHtmlId(column.html)
        }));
        const dataElement: DataElement = {
          id: layoutKey,
          name: layout.name,
          type: 'columns',
          icon: <Eye />,
          preview: previewHtml,
          classes: layout.classes,
          layoutUid: layoutKey,
          layoutRows: layout.rowLayouts?.length ?? layout.rows,
          layoutRowLayouts: layout.rowLayouts,
          columnSettings,
          obj: {
            content: '',
            html: <ColumnElement layout={layout} />,
            description: '',
            draggable: true,
            type: 'column',
            name: layout.name
          },
          primarytype: ''
        };

        return dataElement;
      });

      return { columns: mappedColumns };
    }),

  setDesigns: (layoutDefs) =>
    set(() => {
      const mappedDesigns: DataElement[] = layoutDefs.map((layout) => {
        const designHtml = layout.html || layout.preview || '';
        const layoutKey = layout.key ?? layout.uid;

        const mappedType = 'design';
        const dataElement: DataElement = {
          id: layoutKey,
          name: layout.name,
          type: mappedType,
          icon: <Eye />,
          preview: layout.preview || layout.html,
          classes: layout.classes,
          obj: {
            content: designHtml,
            html: (
              <div
                className={layout.classes ?? ''}
                dangerouslySetInnerHTML={{ __html: designHtml }}
              />
            ),
            htmlString: designHtml,
            templateHtmlString: designHtml,
            description: '',
            draggable: true,
            type: mappedType,
            name: layout.name
          },
          primarytype: 'design',
          layoutUid: layoutKey
        };

        return dataElement;
      });

      return { designs: mappedDesigns };
    })
}));
