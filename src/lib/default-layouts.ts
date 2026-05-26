import type { LayoutsMap } from '@/types/layout';

const rowHtml = '<div class="row">*</div>';
const columnHtml = '<div class="column">*</div>';

export const DEFAULT_LAYOUTS: LayoutsMap = {
  '1columninformational': {
    uid: '1columninformational',
    name: '1 Column - Informational White',
    type: 'columns',
    classes: 'row',
    html: rowHtml,
    preview:
      '<div style="display:grid;grid-template-columns:minmax(0,1fr);gap:8px"><div style="background:#e2e8f0;height:36px;border-radius:6px"></div></div>',
    droppable: false,
    columns: [
      {
        width: '1',
        html: columnHtml,
        classes: 'column p-6 rounded-5 bg-light mb-18',
        droppable: true
      }
    ]
  },
  '2columns': {
    uid: '2columns',
    name: '2 Columns - Equal',
    type: 'columns',
    classes: 'row',
    html: rowHtml,
    preview:
      '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px"><div style="background:#e2e8f0;height:36px;border-radius:6px"></div><div style="background:#e2e8f0;height:36px;border-radius:6px"></div></div>',
    droppable: false,
    columns: [
      { width: '1', html: columnHtml, classes: 'column', droppable: true },
      { width: '1', html: columnHtml, classes: 'column', droppable: true }
    ]
  },
  '2columnswideright': {
    uid: '2columnswideright',
    name: '2 Columns - Left Small',
    type: 'columns',
    classes: 'row',
    html: rowHtml,
    preview:
      '<div style="display:grid;grid-template-columns:1fr 2fr;gap:8px"><div style="background:#e2e8f0;height:36px;border-radius:6px"></div><div style="background:#e2e8f0;height:36px;border-radius:6px"></div></div>',
    droppable: false,
    columns: [
      { width: '1', html: columnHtml, classes: 'column', droppable: true },
      { width: '2', html: columnHtml, classes: 'column', droppable: true }
    ]
  },
  '2columnswideleft': {
    uid: '2columnswideleft',
    name: '2 Columns - Left Big',
    type: 'columns',
    classes: 'row',
    html: rowHtml,
    preview:
      '<div style="display:grid;grid-template-columns:2fr 1fr;gap:8px"><div style="background:#e2e8f0;height:36px;border-radius:6px"></div><div style="background:#e2e8f0;height:36px;border-radius:6px"></div></div>',
    droppable: false,
    columns: [
      { width: '2', html: columnHtml, classes: 'column', droppable: true },
      { width: '1', html: columnHtml, classes: 'column', droppable: true }
    ]
  },
  '3columns': {
    uid: '3columns',
    name: '3 Columns',
    type: 'columns',
    classes: 'row',
    html: rowHtml,
    preview:
      '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px"><div style="background:#e2e8f0;height:36px;border-radius:6px"></div><div style="background:#e2e8f0;height:36px;border-radius:6px"></div><div style="background:#e2e8f0;height:36px;border-radius:6px"></div></div>',
    droppable: false,
    columns: [
      { width: '1', html: columnHtml, classes: 'column', droppable: true },
      { width: '1', html: columnHtml, classes: 'column', droppable: true },
      { width: '1', html: columnHtml, classes: 'column', droppable: true }
    ]
  },
  '4columns': {
    uid: '4columns',
    name: '4 Columns',
    type: 'columns',
    classes: 'row',
    html: rowHtml,
    preview:
      '<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px"><div style="background:#e2e8f0;height:36px;border-radius:6px"></div><div style="background:#e2e8f0;height:36px;border-radius:6px"></div><div style="background:#e2e8f0;height:36px;border-radius:6px"></div><div style="background:#e2e8f0;height:36px;border-radius:6px"></div></div>',
    droppable: false,
    columns: [
      { width: '1', html: columnHtml, classes: 'column', droppable: true },
      { width: '1', html: columnHtml, classes: 'column', droppable: true },
      { width: '1', html: columnHtml, classes: 'column', droppable: true },
      { width: '1', html: columnHtml, classes: 'column', droppable: true }
    ]
  },
  'whitespace': {
    uid: 'whitespace',
    name: 'White Space',
    type: 'design',
    html: '<br>',
    preview: '<div style="border:1px dashed #cbd5f5;height:20px;border-radius:4px"></div>',
    classes: '',
    droppable: false
  },
  'horizontalrule': {
    uid: 'horizontalrule',
    name: 'Horizontal Rule',
    type: 'design',
    html: '<hr>',
    preview: '<hr>',
    classes: '',
    droppable: false
  }
};
