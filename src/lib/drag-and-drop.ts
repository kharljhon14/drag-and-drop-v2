import { cloneElement, isValidElement, type ReactElement } from 'react';

import type { DataElement } from '@/const';

export interface CanvasClipboard {
  rootId: string;
  rootParentColumnId?: string;
  elements: DataElement[];
}

export function createCanvasItem(base: DataElement, parentColumnId = 'canvas'): DataElement {
  const newId = `${base.id}:${Date.now()}:${Math.random()}`;
  let newObj = base.obj;
  const columnSettings = base.columnSettings
    ? base.columnSettings.map((setting) => ({ ...setting }))
    : undefined;
  const rowIndex = typeof base.layoutRowIndex === 'number' ? base.layoutRowIndex : undefined;

  if (base.type === 'columns' && isValidElement(base.obj.html)) {
    const htmlElement = base.obj.html as ReactElement<Record<string, unknown>>;
    newObj = {
      ...base.obj,
      html: cloneElement(htmlElement, {
        elementId: newId,
        instanceKey: newId,
        columnKeys: undefined,
        rowIndex
      })
    };
  }

  return {
    ...base,
    obj: newObj,
    id: newId,
    instanceKey: base.type === 'columns' ? newId : base.instanceKey,
    parentColumnId,
    layoutUid: base.layoutUid,
    layoutRowIndex: rowIndex,
    layoutRowLayouts: base.layoutRowLayouts,
    layoutColumns: base.layoutColumns,
    columnSettings
  };
}

const createDuplicateId = (base: string, timestamp: number) =>
  `${base}-copy-${timestamp}-${Math.floor(Math.random() * 1000)}`;

const cloneCanvasTreeItem = (
  item: DataElement,
  newId: string,
  newParentId: string | undefined,
  newInstanceKey?: string
): DataElement => {
  const columnSettings = item.columnSettings
    ? item.columnSettings.map((setting) => ({ ...setting }))
    : undefined;

  const cloned: DataElement = {
    ...item,
    id: newId,
    parentColumnId: newParentId,
    columnSettings,
    instanceKey:
      item.type === 'columns' ? (newInstanceKey ?? item.instanceKey ?? newId) : item.instanceKey,
    obj: {
      ...item.obj,
      htmlId: undefined
    }
  };

  if (item.type === 'columns' && isValidElement(item.obj.html)) {
    const htmlElement = item.obj.html as ReactElement<Record<string, unknown>>;
    cloned.obj = {
      ...cloned.obj,
      html: cloneElement(htmlElement, {
        elementId: newId,
        instanceKey: newInstanceKey ?? newId,
        columnKeys: undefined,
        rowIndex: item.layoutRowIndex
      })
    };
  }

  return cloned;
};

export function createCanvasClipboard(
  items: DataElement[],
  sourceId?: string
): CanvasClipboard | null {
  if (!sourceId) return null;

  const source = items.find((item) => item.id === sourceId);
  if (!source) return null;

  const trackedKeys = new Set([source.id, source.instanceKey ?? source.id]);
  const collectedItems: DataElement[] = [source];
  const collectedIds = new Set([source.id]);

  let added = true;
  while (added) {
    added = false;

    for (const item of items) {
      if (collectedIds.has(item.id) || !item.parentColumnId) continue;

      const isDescendant = Array.from(trackedKeys).some((key) =>
        item.parentColumnId?.includes(key)
      );
      if (!isDescendant) continue;

      collectedItems.push(item);
      collectedIds.add(item.id);
      trackedKeys.add(item.id);
      if (item.instanceKey) trackedKeys.add(item.instanceKey);
      added = true;
    }
  }

  return {
    rootId: source.id,
    rootParentColumnId: source.parentColumnId,
    elements: collectedItems
  };
}

export function duplicateCanvasClipboard(
  clipboard: CanvasClipboard,
  targetParentColumnId: string
): { elements: DataElement[]; rootId: string } | null {
  const [source] = clipboard.elements;
  if (!source) return null;

  const timestamp = Date.now();
  const makeId = (base: string) => createDuplicateId(base, timestamp);
  const newRootId = makeId(source.id);
  const sourceInstanceKey = source.instanceKey ?? source.id;
  const instanceKeyMap = new Map<string, string>();
  instanceKeyMap.set(
    sourceInstanceKey,
    source.type === 'columns' ? makeId(sourceInstanceKey) : newRootId
  );

  const remapParentId = (parentId?: string) => {
    if (!parentId) return parentId;

    let nextParentId = parentId;
    instanceKeyMap.forEach((newKey, oldKey) => {
      nextParentId = nextParentId.replace(oldKey, newKey);
    });
    return nextParentId;
  };

  const duplicatedItems: DataElement[] = [
    cloneCanvasTreeItem(
      source,
      newRootId,
      targetParentColumnId,
      source.type === 'columns' ? instanceKeyMap.get(sourceInstanceKey) : undefined
    )
  ];
  const copiedIds = new Set<string>([source.id]);

  let added = true;
  while (added) {
    added = false;

    for (const item of clipboard.elements) {
      if (copiedIds.has(item.id) || !item.parentColumnId) continue;

      const shouldCopy = Array.from(instanceKeyMap.keys()).some((oldKey) =>
        item.parentColumnId?.includes(oldKey)
      );
      if (!shouldCopy) continue;

      const newItemId = makeId(item.id);
      let newChildInstanceKey: string | undefined;
      if (item.type === 'columns') {
        const oldInstanceKey = item.instanceKey ?? item.id;
        newChildInstanceKey = makeId(oldInstanceKey);
        instanceKeyMap.set(oldInstanceKey, newChildInstanceKey);
      }

      duplicatedItems.push(
        cloneCanvasTreeItem(
          item,
          newItemId,
          remapParentId(item.parentColumnId),
          newChildInstanceKey
        )
      );
      copiedIds.add(item.id);
      added = true;
    }
  }

  return { elements: duplicatedItems, rootId: newRootId };
}

export const moveCanvasElement = (
  elements: DataElement[],
  elementId: string,
  direction: 'up' | 'down'
) => {
  const index = elements.findIndex((item) => item.id === elementId);
  if (index === -1) return elements;

  const parentId = elements[index].parentColumnId ?? 'canvas';
  const siblingIndices = elements.reduce<number[]>((acc, item, idx) => {
    const itemParent = item.parentColumnId ?? 'canvas';
    if (itemParent === parentId) acc.push(idx);
    return acc;
  }, []);

  const position = siblingIndices.indexOf(index);
  if (position === -1) return elements;

  const targetIndex =
    siblingIndices[position + (direction === 'up' ? -1 : 1)];
  if (targetIndex === undefined) return elements;

  const next = elements.slice();
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  return next;
};

const DRAG_IGNORE_SELECTOR = [
  'a',
  'input',
  'textarea',
  'select',
  'option',
  'button',
  'label',
  'iframe',
  '.tox',
  '.tox-tinymce-aux',
  '[class*="tox-"]',
  '[data-mce-name]',
  '[role="menu"]',
  '[role="menuitem"]',
  '[role="listbox"]',
  '[role="option"]',
  '[contenteditable="true"]',
  '[data-dnd-no-drag="true"]'
].join(',');

const SHORTCUT_INPUT_SELECTOR = [
  'input',
  'textarea',
  'select',
  '.tox',
  '.tox-tinymce-aux',
  '[class*="tox-"]',
  '[data-mce-name]',
  '[role="textbox"]',
  '[contenteditable="true"]'
].join(',');

export const shouldIgnoreDragStart = (target: EventTarget | null) => {
  const node = target instanceof Node ? target : null;
  const el =
    node instanceof Element
      ? node
      : node?.nodeType === Node.TEXT_NODE
        ? node.parentElement
        : null;
  if (!el) return false;
  if (el.closest('[data-dnd-handle="true"]')) return false;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  return Boolean(el.closest(DRAG_IGNORE_SELECTOR));
};

export const isShortcutInputTarget = (target: EventTarget | null) => {
  const node = target instanceof Node ? target : null;
  const el =
    node instanceof Element
      ? node
      : node?.nodeType === Node.TEXT_NODE
        ? node.parentElement
        : null;
  if (!el) return false;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  return Boolean(el.closest(SHORTCUT_INPUT_SELECTOR));
};
