import type { DataElement } from '@/const';
import { buildColumnKey } from '@/lib/columns';
import { buildElementHtml } from '@/lib/content-html';
import { parseInlineStyle } from '@/lib/inline-style';
import { buildVideoHtml } from '@/lib/video-url';
import type {
  ColumnSlotNode,
  ContentNode,
  DesignColumnsNode,
  DesignNode,
  LayoutDefinition,
  LayoutNode,
  LayoutTree
} from '@/types/layout';

type LayoutColumnDefinition = NonNullable<LayoutDefinition['columns']>[number];

const ROOT_KEY = 'layout:root:column:0';
const ROOT_HTML = '<div className={styles.pvlRoot}>*</div>';

const normalizeHtml = (value?: string) => (value && value.includes('*') ? value : `${value ?? ''}`);

const mergeClasses = (...values: Array<string | undefined>) => {
  const tokens = values
    .flatMap((value) => (value ? value.split(/[\s,]+/) : []))
    .map((token) => token.trim())
    .filter(Boolean);

  const unique = Array.from(new Set(tokens));
  return unique.length > 0 ? unique.join(' ') : '';
};

const injectInlineStyle = (html: string, inlineStyle?: string) => {
  const style = inlineStyle?.trim();
  if (!style) return html;

  const match = html.match(/^<([a-zA-Z0-9-]+)([^>]*)>/);
  if (!match) return html;

  const [fullTag, , attrs] = match;
  const styleMatch = attrs.match(/\sstyle=["']([^"']*)["']/);

  if (styleMatch) {
    const existing = styleMatch[1].trim();
    const mergedStyles = {
      ...parseInlineStyle(existing),
      ...parseInlineStyle(style)
    } as Record<string, string>;
    const merged = Object.entries(mergedStyles)
      .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
      .map(([key, value]) => {
        const cssKey = key.startsWith('--')
          ? key
          : key.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
        return `${cssKey}:${String(value).trim()}`;
      })
      .join(';');
    const replaced = fullTag.replace(styleMatch[0], merged ? ` style="${merged}"` : '');
    return html.replace(fullTag, replaced);
  }

  const replaced = fullTag.replace(/>$/, ` style="${style}">`);
  return html.replace(fullTag, replaced);
};

const injectClassName = (html: string, className?: string) => {
  const classes = className?.trim();
  if (!classes) return html;

  const match = html.match(/^<([a-zA-Z0-9-]+)([^>]*)>/);
  if (!match) return html;

  const [fullTag, , attrs] = match;
  const classMatch = attrs.match(/\sclass=["']([^"']*)["']/);
  const merged = mergeClasses(classMatch?.[1], classes);
  if (!merged) return html;

  if (classMatch) {
    const replaced = fullTag.replace(classMatch[0], ` class="${merged}"`);
    return html.replace(fullTag, replaced);
  }

  const replaced = fullTag.replace(/>$/, ` class="${merged}">`);
  return html.replace(fullTag, replaced);
};

const injectHtmlId = (html: string, htmlId?: string) => {
  const id = htmlId?.trim();
  if (!id) return html;

  const match = html.match(/^<([a-zA-Z0-9-]+)([^>]*)>/);
  if (!match) return html;

  const [fullTag, , attrs] = match;
  const idMatch = attrs.match(/\sid=["']([^"']*)["']/);

  if (idMatch) {
    const replaced = fullTag.replace(idMatch[0], ` id="${id}"`);
    return html.replace(fullTag, replaced);
  }

  const replaced = fullTag.replace(/>$/, ` id="${id}">`);
  return html.replace(fullTag, replaced);
};

const extractHtmlElement = (html?: string) => {
  if (!html) return undefined;
  const match = html.match(/^<\s*([a-zA-Z0-9-]+)/);
  return match?.[1]?.toLowerCase();
};

const extractInlineStyle = (html?: string) => {
  if (!html) return '';
  const match = html.match(/\sstyle=["']([^"']*)["']/i);
  return match?.[1] ?? '';
};

const buildContentNode = (
  element: DataElement,
  position: number,
  parentId: string
): ContentNode => {
  const allowedTypes: ContentNode['type'][] = [
    'text',
    'textarea',
    'block',
    'image',
    'images',
    'video',
    'embed',
    'wysiwyg_basic',
    'wysiwyg_advanced',
    'article_writer',
    'rich',
    'link',
    'date',
    'number',
    'currency'
  ];
  const normalizedType = element.type === 'image' ? 'images' : element.type;
  const mappedType: ContentNode['type'] = allowedTypes.includes(normalizedType as ContentNode['type'])
    ? (normalizedType as ContentNode['type'])
    : normalizedType === 'text'
      ? 'text'
      : normalizedType === 'textarea'
        ? 'textarea'
        : 'block';

  const className = element.classes ?? element.obj.className;
  const content = element.obj.templateContent ?? element.obj.content ?? '';
  const rawHtml = buildElementHtml(element, 'save');
  const detectedTag = extractHtmlElement(rawHtml) ?? 'div';

  let html = rawHtml;
  if (mappedType === 'text') {
    const tag = /^h[1-6]$/.test(detectedTag) ? detectedTag : 'h1';
    html = `<${tag}>${content}</${tag}>`;
  } else if (mappedType === 'textarea') {
    html = `<p>${content}</p>`;
  } else if (mappedType === 'wysiwyg_basic') {
    html = content || rawHtml;
  } else if (mappedType === 'images') {
    html = content ? `<img width="100%" src="${content}" alt="placeholder">` : '';
  } else if (mappedType === 'video') {
    html = content ? buildVideoHtml(content, { width: '100%' }) : '';
  } else if (mappedType === 'embed' || mappedType === 'block') {
    html = content || rawHtml;
  }

  html = injectInlineStyle(html, element.obj.inlineStyle);
  html = injectClassName(html, className);
  html = injectHtmlId(html, element.obj.htmlId);
  const htmlElement =
    mappedType === 'wysiwyg_basic'
      ? 'html'
      : mappedType === 'images'
        ? 'img'
        : mappedType === 'video'
          ? (extractHtmlElement(html) ?? 'video')
          : mappedType === 'embed'
            ? 'iframe'
            : extractHtmlElement(html);
  const inlineStyle = extractInlineStyle(html);
  const parsedStyles = parseInlineStyle(inlineStyle);
  const styles =
    Object.keys(parsedStyles).length > 0
      ? (parsedStyles as Record<string, string>)
      : mappedType === 'block'
        ? undefined
        : {};

  const icon =
    mappedType === 'text'
      ? 'text-height'
      : mappedType === 'textarea'
        ? 'align-justify'
        : mappedType === 'wysiwyg_basic'
          ? 'outdent'
          : mappedType === 'images'
            ? 'images'
            : undefined;
  const model = mappedType === 'block' ? element.obj.modelZuid : undefined;
  const blockFieldsReadOnly =
    mappedType === 'block' ? Boolean(element.obj.blockFieldsReadOnly) : undefined;

  return {
    icon,
    model,
    name: element.name,
    type: mappedType,
    html,
    description: element.obj.description ?? '',
    draggable: element.obj.draggable ?? true,
    content,
    position,
    fullName: element.id,
    htmlElement,
    styles,
    primarytype: 'content',
    newLoc: parentId,
    oldLoc: parentId,
    classes: className,
    id: element.id,
    contentOverride: element.obj.contentOverride,
    manualContent: element.obj.manualContent,
    blockFieldsReadOnly
  };
};

const createColumnSlotNode = (
  column: LayoutColumnDefinition,
  children: Record<string, ContentNode | DesignColumnsNode | DesignNode> | undefined,
  overrides?: { classes?: string; inlineStyle?: string; htmlId?: string }
): ColumnSlotNode => ({
  width: String(column.width),
  html: (() => {
    const baseHtml = normalizeHtml(column.html || '<div>*</div>');
    const styledHtml = injectInlineStyle(baseHtml, overrides?.inlineStyle);
    const withId = injectHtmlId(styledHtml, overrides?.htmlId);
    const mergedClasses = mergeClasses(column.classes, overrides?.classes);
    return injectClassName(withId, mergedClasses);
  })(),
  classes: mergeClasses(column.classes, overrides?.classes),
  droppable: column.droppable ?? true,
  children: children && Object.keys(children).length > 0 ? children : undefined
});

const createColumnsNode = (
  element: DataElement,
  position: number,
  parentId: string,
  layoutDef?: LayoutDefinition,
  childrenMap?: Record<string, ColumnSlotNode>,
  columns?: LayoutColumnDefinition[]
): DesignColumnsNode => {
  return {
    uid: element.layoutUid ?? layoutDef?.uid ?? element.id,
    name: element.name,
    type: 'columns',
    classes: mergeClasses(layoutDef?.classes, element.classes, element.obj.className),
    html: injectHtmlId(
      injectInlineStyle(
        normalizeHtml(layoutDef?.html ?? '<div>*</div>'),
        element.obj.inlineStyle
      ),
      element.obj.htmlId
    ),
    preview: layoutDef?.preview ?? '',
    droppable: layoutDef?.droppable ?? true,
    numberOfColumns: layoutDef?.numberOfColumns,
    widthPerColumns: layoutDef?.widthPerColumns,
    groupCategory: layoutDef?.groupCategory,
    group: layoutDef?.group,
    columns:
      columns?.map((column) => ({
        width: String(column.width),
        html: normalizeHtml(column.html || '<div>*</div>'),
        classes: column.classes ?? '',
        droppable: column.droppable ?? true
      })) ?? [],
    position,
    fullName: element.id,
    primarytype: 'design',
    newLoc: parentId,
    oldLoc: parentId,
    children: childrenMap
  };
};

const createDesignNode = (
  element: DataElement,
  position: number,
  parentId: string,
  layoutDef?: LayoutDefinition
): DesignNode => {
  const baseHtml =
    layoutDef?.html
    ?? element.obj.templateHtmlString
    ?? element.obj.htmlString
    ?? element.obj.content
    ?? '<div>*</div>';
  const html = injectHtmlId(
    injectInlineStyle(normalizeHtml(baseHtml), element.obj.inlineStyle),
    element.obj.htmlId
  );

  return {
    uid: layoutDef?.uid ?? element.layoutUid ?? element.id,
    name: element.name,
    type: 'design',
    html,
    preview: layoutDef?.preview ?? element.preview ?? '',
    classes: mergeClasses(layoutDef?.classes, element.classes, element.obj.className),
    droppable: layoutDef?.droppable ?? false,
    position,
    fullName: element.id,
    primarytype: 'design',
    newLoc: parentId,
    oldLoc: parentId
  };
};

const groupElementsByParent = (elements: DataElement[]) => {
  const grouped = new Map<string, DataElement[]>();

  elements.forEach((element) => {
    const parent = element.parentColumnId ?? 'canvas';
    if (!grouped.has(parent)) {
      grouped.set(parent, []);
    }
    grouped.get(parent)!.push(element);
  });

  return grouped;
};

const buildChildren = (
  grouped: Map<string, DataElement[]>,
  layouts: Record<string, LayoutDefinition>,
  parentGroupId: string,
  parentTreeId: string
) => {
  const layoutByUid = (uid?: string) => {
    if (!uid) return undefined;
    const direct = layouts[uid];
    if (direct) return direct;
    return Object.values(layouts).find((layout) => layout.uid === uid);
  };

  const elements = grouped.get(parentGroupId) ?? [];
  const entries: Array<[string, ContentNode | DesignColumnsNode | DesignNode]> = [];

  elements.forEach((element, index) => {
    if (element.type === 'columns') {
      const layoutUid = element.layoutUid ?? element.id;
      const layoutDef = layoutByUid(layoutUid);
      const rowIndex = typeof element.layoutRowIndex === 'number' ? element.layoutRowIndex : 0;
      const layoutColumns = element.layoutColumns && element.layoutColumns.length > 0
        ? element.layoutColumns
        : layoutDef?.rowLayouts?.[rowIndex]?.columns
          ?? layoutDef?.columns;
      const columns = (layoutColumns?.length
        ? layoutColumns
        : [{ width: '1', html: '<div>*</div>', classes: '', droppable: true }]
      ).map((column) => ({
        ...column,
        width: String(column.width ?? '1')
      }));

      const childrenSlots: Record<string, ColumnSlotNode> = {};
      const columnSettings = element.columnSettings ?? [];

      columns.forEach((column, columnIndex) => {
        const columnKey = buildColumnKey(element.id, column.width, element.name, columnIndex);
        const dropId = columnKey;
        const slotChildren = buildChildren(grouped, layouts, dropId, columnKey);
        childrenSlots[columnKey] = createColumnSlotNode(
          column,
          slotChildren,
          columnSettings[columnIndex]
        );
      });

      const node = createColumnsNode(element, index, parentTreeId, layoutDef, childrenSlots, columns);
      entries.push([element.id, node]);
      return;
    }

    if (element.type === 'design') {
      const layoutUid = element.layoutUid ?? element.id;
      const layoutDef = layoutByUid(layoutUid);
      entries.push([element.id, createDesignNode(element, index, parentTreeId, layoutDef)]);
      return;
    }

    entries.push([element.id, buildContentNode(element, index, parentTreeId)]);
  });

  return Object.fromEntries(entries);
};

export const buildLayoutTreeFromCanvas = (
  elements: DataElement[],
  layouts?: Record<string, LayoutDefinition>
): LayoutTree => {
  const grouped = groupElementsByParent(elements);
  const children = buildChildren(grouped, layouts ?? {}, 'canvas', ROOT_KEY);

  const rootNode: LayoutNode = {
    name: ROOT_KEY,
    html: ROOT_HTML,
    children: Object.keys(children).length > 0 ? children : undefined
  };

  return { [ROOT_KEY]: rootNode };
};

export const buildHtmlFromLayoutTree = (layout: LayoutTree) => {
  const getTabs = (depth: number) => '\t'.repeat(depth);
  const isColumnSlotNode = (
    value: LayoutNode | ContentNode | DesignColumnsNode | DesignNode | ColumnSlotNode
  ): value is ColumnSlotNode =>
    !('primarytype' in value) && 'width' in value && 'droppable' in value;

  const renderNodes = (
    nodes: Record<string, LayoutNode | ContentNode | DesignColumnsNode | DesignNode | ColumnSlotNode>,
    depth: number
  ) => {
    let output = '';
    for (const [, obj] of Object.entries(nodes)) {
      const tabs = getTabs(depth);
      let content = '';

      if ('children' in obj && obj.children) {
        const htmlSplit = obj.html ? obj.html.split('*') : [''];
        if (htmlSplit[0]) {
          content += `${tabs}${htmlSplit[0]}\n`;
        }
        content += renderNodes(obj.children, depth + 1);
        if (htmlSplit[1]) {
          content += `${tabs}${htmlSplit[1]}\n`;
        }
      } else if ('html' in obj && obj.html) {
        const html = isColumnSlotNode(obj) ? obj.html.replace('*', '') : obj.html;
        if (html.trim()) {
          content += `${tabs}${html}\n`;
        }
      }
      output += content;
    }
    return output;
  };

  const html = renderNodes(layout, 0);
  return html.trimEnd();
};
