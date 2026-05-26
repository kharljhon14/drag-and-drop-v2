import {
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  MeasuringStrategy,
  type Modifier,
  PointerSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors
} from '@dnd-kit/core';
import { restrictToWindowEdges } from '@dnd-kit/modifiers';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import Canvas from '@/components/canvas/canvas';
import { DeleteDropZone } from '@/components/canvas/delete-drop-zone';
import { DragOverlayElement } from '@/components/drag-and-drop/drag-overlay-element';
import PropertiesSidebar from '@/components/side-nav/properties-sidebar';
import SideNavigation from '@/components/side-nav/side-navigation';
import { type DataElement, ELEMENTS } from '@/const';
import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useCurrentItem } from '@/hooks/api/items/use-current-item';
import { usePreviewKey } from '@/hooks/api/settings/use-get-preview-key';
import { useIsSavingViews, useSaveViews } from '@/hooks/api/views/use-save-views';
import { useActiveDragElement } from '@/hooks/drag-and-drop/use-active-drag-element';
import { useCanvasLoading } from '@/hooks/drag-and-drop/use-canvas-loading';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { useDraggableBlocks } from '@/hooks/drag-and-drop/use-draggable-blocks';
import { useDraggableLayouts } from '@/hooks/drag-and-drop/use-draggable-layouts';
import { useDropIndicator } from '@/hooks/drag-and-drop/use-drop-indicator';
import { useSelectedElement } from '@/hooks/drag-and-drop/use-selected-element';
import { isColumnKey } from '@/lib/columns';
import { buildElementHtml, hasParsley } from '@/lib/content-html';
import {
  createCanvasClipboard,
  createCanvasItem,
  duplicateCanvasClipboard,
  isShortcutInputTarget,
  type CanvasClipboard
} from '@/lib/drag-and-drop';
import { buildParsleyPreviewKey, fetchParsleyPreview } from '@/lib/parsley-preview';

export default function EditorShell() {
  const { activeElement, setActiveElement } = useActiveDragElement();
  const isCanvasLoading = useCanvasLoading((state) => state.isCanvasLoading);
  const { canvasElements, setCanvasElements, undo, redo, canUndo, canRedo } =
    useCanvasElements();
  const { setIndicator } = useDropIndicator();
  const { selectedElementId, setSelectedElementId } = useSelectedElement();
  const queryClient = useQueryClient();
  const { currentInstance } = useCurrentInstance();
  const { currentItem } = useCurrentItem();
  const isSavingViews = useIsSavingViews();
  const { save, canSave } = useSaveViews();
  const { previewKey } = usePreviewKey();
  const pointerXRef = useRef<number | null>(null);
  const pointerYRef = useRef<number | null>(null);
  const grabOffsetRef = useRef<{ x: number; y: number } | null>(null);
  const clipboardRef = useRef<CanvasClipboard | null>(null);
  const [overlaySize, setOverlaySize] = useState<{ width: number; height: number } | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 }
    }),
    useSensor(TouchSensor, {
      activationConstraint: { distance: 6 }
    })
  );

  const { columns: layoutColumns, designs: layoutDesigns } = useDraggableLayouts();
  const { blocks } = useDraggableBlocks();
  const isDraggingCanvasElement = useMemo(
    () => Boolean(activeElement && canvasElements.some((item) => item.id === activeElement.id)),
    [activeElement, canvasElements]
  );
  const isCanvasInteractionLocked = isCanvasLoading || isSavingViews;

  const prefetchParsleyPreview = useCallback(
    (element?: DataElement) => {
      if (!element || !currentInstance?.randomHash) return;
      const html = buildElementHtml(element);
      if (!hasParsley(html)) return;
      const itemZuid = currentItem?.zuid;
      const queryKey = buildParsleyPreviewKey(
        currentInstance.randomHash,
        previewKey,
        itemZuid,
        html
      );
      if (queryClient.getQueryData(queryKey)) return;
      queryClient.prefetchQuery({
        queryKey,
        queryFn: () => fetchParsleyPreview(html, currentInstance.randomHash, previewKey, itemZuid),
        staleTime: 1000 * 60 * 5
      });
    },
    [currentInstance?.randomHash, previewKey, currentItem?.zuid, queryClient]
  );

  useEffect(() => {
    if (!activeElement) {
      pointerXRef.current = null;
      pointerYRef.current = null;
      return;
    }

    const handlePointerMove = (event: PointerEvent) => {
      pointerXRef.current = event.clientX;
      pointerYRef.current = event.clientY;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, [activeElement]);

  useEffect(() => {
    if (!isSavingViews) return;
    setIndicator(undefined);
    setActiveElement(undefined);
    grabOffsetRef.current = null;
    setOverlaySize(null);
  }, [isSavingViews, setActiveElement, setIndicator]);

  const getEventClientPoint = (event: Event | null | undefined) => {
    if (!event) return null;
    if ('touches' in event) {
      const touchEvent = event as TouchEvent;
      const touch = touchEvent.touches[0];
      if (touch) return { x: touch.clientX, y: touch.clientY };
    }
    if ('clientX' in event) {
      const mouseEvent = event as MouseEvent;
      return { x: mouseEvent.clientX, y: mouseEvent.clientY };
    }
    return null;
  };

  const getActivatorClientY = (event: DragStartEvent) => {
    const point = getEventClientPoint(event.activatorEvent ?? null);
    return point?.y ?? null;
  };

  const getActivatorClientX = (event: DragStartEvent) => {
    const point = getEventClientPoint(event.activatorEvent ?? null);
    return point?.x ?? null;
  };

  const alignOverlayToCursor: Modifier = ({ draggingNodeRect, overlayNodeRect, transform }) => {
    if (!draggingNodeRect) return transform;
    const grabOffset = grabOffsetRef.current;
    if (!grabOffset) return transform;

    const overlayWidth = overlayNodeRect?.width ?? draggingNodeRect.width;
    const overlayHeight = overlayNodeRect?.height ?? draggingNodeRect.height;
    const scaleX = overlayWidth / draggingNodeRect.width;
    const scaleY = overlayHeight / draggingNodeRect.height;

    return {
      ...transform,
      x: transform.x + grabOffset.x - grabOffset.x * scaleX,
      y: transform.y + grabOffset.y - grabOffset.y * scaleY
    };
  };

  const getContainerId = (target: DragOverEvent['over'] | DragEndEvent['active'] | null) => {
    if (!target) return null;

    const data = target.data?.current as { containerId?: string; type?: string } | undefined;
    if (data?.type === 'delete-zone') return null;
    if (data?.containerId) return data.containerId;

    const idStr = String(target.id);
    if (idStr === 'delete-zone') return null;
    if (data?.type === 'container') return idStr;
    if (idStr === 'canvas') return 'canvas';

    const foundItem = canvasElements.find((item) => item.id === idStr);
    if (foundItem) return foundItem.parentColumnId ?? 'canvas';

    if (isColumnKey(idStr)) return idStr;

    return null;
  };

  const collisionDetection: CollisionDetection = useMemo(
    () => (args) => {
      const pointerCollisions = pointerWithin(args);
      let collisions = pointerCollisions.length ? pointerCollisions : rectIntersection(args);
      if (collisions.length === 0 && args.pointerCoordinates) {
        const canvasRoot =
          typeof document !== 'undefined'
            ? document.querySelector<HTMLElement>('[data-canvas-root="true"]')
            : null;
        const rect = canvasRoot?.getBoundingClientRect();
        const pointer = args.pointerCoordinates;
        const insideCanvas = rect
          ? pointer.x >= rect.left &&
            pointer.x <= rect.right &&
            pointer.y >= rect.top &&
            pointer.y <= rect.bottom
          : true;
        if (insideCanvas) {
          collisions = closestCenter(args);
        }
      }

      if (collisions.length === 0) return collisions;

      const containerById = new Map(
        args.droppableContainers.map((container) => [container.id, container])
      );

      const deleteCollision = collisions.find((collision) => {
        const container = containerById.get(collision.id);
        const data = container?.data?.current as { type?: string } | undefined;
        return data?.type === 'delete-zone' || String(collision.id) === 'delete-zone';
      });

      if (deleteCollision) return [deleteCollision];

      const sorted = [...collisions].sort((a, b) => {
        const rectA = args.droppableRects.get(a.id);
        const rectB = args.droppableRects.get(b.id);
        if (!rectA || !rectB) return 0;
        const areaA = rectA.width * rectA.height;
        const areaB = rectB.width * rectB.height;
        return areaA - areaB;
      });

      const itemCollisions = sorted.filter((collision) => {
        const container = containerById.get(collision.id);
        const data = container?.data?.current as { type?: string } | undefined;
        return data?.type === 'item';
      });

      const containerCollisions = sorted.filter((collision) => {
        const container = containerById.get(collision.id);
        const data = container?.data?.current as { type?: string } | undefined;
        return data?.type === 'container';
      });

      const childContainerCollision = containerCollisions.find((collision) => {
        const container = containerById.get(collision.id);
        const data = container?.data?.current as { containerId?: string } | undefined;
        const id = data?.containerId ?? String(collision.id);
        return id !== 'canvas' && isColumnKey(String(id));
      });

      if (childContainerCollision) return [childContainerCollision];

      if (itemCollisions.length > 0) return itemCollisions;

      const primary = sorted[0];
      const primaryContainer = containerById.get(primary.id);
      const primaryData = primaryContainer?.data?.current as { containerId?: string } | undefined;
      const containerId = primaryData?.containerId ?? String(primary.id);

      const pointer = args.pointerCoordinates ?? {
        x: args.collisionRect.left + args.collisionRect.width / 2,
        y: args.collisionRect.top + args.collisionRect.height / 2
      };

      let closest: { id: string; distance: number } | null = null;

      for (const container of args.droppableContainers) {
        const data = container.data?.current as { type?: string; containerId?: string } | undefined;
        if (data?.type !== 'item' || data.containerId !== containerId) continue;

        const rect = args.droppableRects.get(container.id);
        if (!rect) continue;

        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const distance = Math.hypot(pointer.x - centerX, pointer.y - centerY);

        if (!closest || distance < closest.distance) {
          closest = { id: String(container.id), distance };
        }
      }

      if (closest) {
        const closestCollision = sorted.find((collision) => collision.id === closest.id);
        return closestCollision ? [closestCollision] : [{ id: closest.id }];
      }

      return sorted;
    },
    [canvasElements]
  );

  const insertItemAt = (
    items: DataElement[],
    newItem: DataElement,
    containerId: string,
    targetIndex: number
  ) => {
    const nextItems: DataElement[] = [];
    let inserted = false;
    let containerCount = 0;

    for (const item of items) {
      const itemContainer = item.parentColumnId ?? 'canvas';
      if (!inserted && itemContainer === containerId && containerCount === targetIndex) {
        nextItems.push(newItem);
        inserted = true;
      }

      nextItems.push(item);

      if (itemContainer === containerId) {
        containerCount += 1;
      }
    }

    if (!inserted) {
      nextItems.push(newItem);
    }

    return nextItems;
  };

  const insertItemsAt = (
    items: DataElement[],
    newItems: DataElement[],
    containerId: string,
    targetIndex: number
  ) => {
    if (newItems.length === 0) return items;
    if (newItems.length === 1) return insertItemAt(items, newItems[0], containerId, targetIndex);

    const nextItems: DataElement[] = [];
    let inserted = false;
    let containerCount = 0;

    for (const item of items) {
      const itemContainer = item.parentColumnId ?? 'canvas';
      if (!inserted && itemContainer === containerId && containerCount === targetIndex) {
        nextItems.push(...newItems);
        inserted = true;
      }

      nextItems.push(item);

      if (itemContainer === containerId) {
        containerCount += 1;
      }
    }

    if (!inserted) {
      nextItems.push(...newItems);
    }

    return nextItems;
  };

  const getPasteTarget = useCallback(
    (items: DataElement[], clipboard: CanvasClipboard) => {
      const selectedItem = selectedElementId
        ? items.find((item) => item.id === selectedElementId)
        : undefined;

      if (selectedItem) {
        const containerId = selectedItem.parentColumnId ?? 'canvas';
        const siblingIndex = items
          .filter((item) => (item.parentColumnId ?? 'canvas') === containerId)
          .findIndex((item) => item.id === selectedItem.id);

        return {
          containerId,
          index: siblingIndex >= 0 ? siblingIndex + 1 : items.length
        };
      }

      const containerId = clipboard.rootParentColumnId ?? 'canvas';
      return {
        containerId,
        index: items.filter((item) => (item.parentColumnId ?? 'canvas') === containerId).length
      };
    },
    [selectedElementId]
  );

  useEffect(() => {
    const hasTextSelection = () => {
      const selection = window.getSelection();
      return Boolean(selection && !selection.isCollapsed && selection.toString().trim());
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const isModifierPressed = event.metaKey || event.ctrlKey;
      if (!isModifierPressed) return;

      const key = event.key.toLowerCase();

      if (key === 's') {
        event.preventDefault();
        if (!canSave || isSavingViews) return;
        void save();
        return;
      }

      if (isCanvasInteractionLocked || isShortcutInputTarget(event.target)) return;

      if (key === 'z' && event.shiftKey) {
        if (!canRedo) return;
        event.preventDefault();
        redo();
        return;
      }

      if (key === 'z') {
        if (!canUndo) return;
        event.preventDefault();
        undo();
        return;
      }

      if (key === 'y' && event.ctrlKey) {
        if (!canRedo) return;
        event.preventDefault();
        redo();
        return;
      }

      if (key === 'c') {
        if (!selectedElementId || hasTextSelection()) return;

        const clipboard = createCanvasClipboard(canvasElements, selectedElementId);
        if (!clipboard) return;

        event.preventDefault();
        clipboardRef.current = clipboard;
        return;
      }

      if (key === 'x') {
        if (!selectedElementId || hasTextSelection()) return;

        const clipboard = createCanvasClipboard(canvasElements, selectedElementId);
        if (!clipboard) return;

        event.preventDefault();
        clipboardRef.current = clipboard;
        const clipboardIds = new Set(clipboard.elements.map((item) => item.id));
        setCanvasElements((items) => items.filter((item) => !clipboardIds.has(item.id)));
        setSelectedElementId(undefined);
        return;
      }

      if (key === 'v') {
        const clipboard = clipboardRef.current;
        if (!clipboard) return;

        event.preventDefault();

        let nextSelectedId: string | undefined;
        setCanvasElements((items) => {
          const target = getPasteTarget(items, clipboard);
          const duplicated = duplicateCanvasClipboard(clipboard, target.containerId);
          if (!duplicated) return items;

          nextSelectedId = duplicated.rootId;
          return insertItemsAt(items, duplicated.elements, target.containerId, target.index);
        });

        if (nextSelectedId) {
          setSelectedElementId(nextSelectedId);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    canRedo,
    canSave,
    canUndo,
    canvasElements,
    getPasteTarget,
    isCanvasInteractionLocked,
    isSavingViews,
    redo,
    save,
    selectedElementId,
    setCanvasElements,
    setSelectedElementId,
    undo
  ]);

  const getPointerY = (event: DragOverEvent | DragEndEvent | DragMoveEvent) => {
    if (pointerYRef.current !== null) return pointerYRef.current;
    const rect = event.active?.rect?.current?.translated;
    const grabOffset = grabOffsetRef.current;
    if (rect && grabOffset) {
      return rect.top + grabOffset.y;
    }
    if (!rect) return null;
    return rect.top + rect.height / 2;
  };

  const getTargetIndexByPointer = (
    items: DataElement[],
    containerId: string,
    pointerY: number | null
  ) => {
    const containerItems = items.filter(
      (item) => (item.parentColumnId ?? 'canvas') === containerId
    );

    if (pointerY === null) return containerItems.length;

    if (containerItems.length === 0) return 0;

    const rects = containerItems.map((item) =>
      document.querySelector<HTMLElement>(`[data-dnd-id="${item.id}"]`)?.getBoundingClientRect()
    );
    if (rects.some((rect) => !rect)) return containerItems.length;

    const resolvedRects = rects as DOMRect[];
    const firstRect = resolvedRects[0];
    if (pointerY <= firstRect.top) return 0;

    for (let index = 0; index < resolvedRects.length; index += 1) {
      const rect = resolvedRects[index];
      const midpoint = rect.top + rect.height / 2;
      if (pointerY < midpoint) {
        return index;
      }
    }

    return containerItems.length;
  };

  const getContainerInfoByPointer = () => {
    if (pointerXRef.current === null || pointerYRef.current === null) return null;
    const el =
      typeof document !== 'undefined'
        ? document.elementFromPoint(pointerXRef.current, pointerYRef.current)
        : null;
    if (!el) return null;
    if (el.closest('[data-drop-container-id="delete-zone"]')) return null;
    const container = el.closest('[data-drop-container-id]') as HTMLElement | null;
    if (!container) return null;
    return {
      id: container.getAttribute('data-drop-container-id') ?? '',
      ownerId: container.getAttribute('data-drop-owner') ?? null
    };
  };

  const getContainerOwner = (target: DragOverEvent['over'] | DragEndEvent['over'] | null) => {
    if (!target) return null;
    const data = target.data?.current as { ownerId?: string | null } | undefined;
    return data?.ownerId ?? null;
  };

  const resolvePreferredContainerId = (
    pointerContainerId: string | null,
    overContainerId: string | null
  ) => {
    if (pointerContainerId && overContainerId) {
      if (pointerContainerId === 'canvas' && overContainerId !== 'canvas') {
        return overContainerId;
      }
      if (overContainerId === 'canvas' && pointerContainerId !== 'canvas') {
        return pointerContainerId;
      }
      return pointerContainerId;
    }

    return pointerContainerId ?? overContainerId;
  };

  const getDescendantKeys = (activeItem: DataElement | undefined, items: DataElement[]) => {
    if (!activeItem) return new Set<string>();
    const queue: string[] = [];
    const seen = new Set<string>();
    const seedKeys = [activeItem.id, activeItem.instanceKey].filter(Boolean) as string[];
    seedKeys.forEach((key) => {
      if (!seen.has(key)) {
        seen.add(key);
        queue.push(key);
      }
    });

    while (queue.length > 0) {
      const currentKey = queue.shift();
      if (!currentKey) continue;
      items.forEach((item) => {
        const parentId = item.parentColumnId ?? '';
        if (!parentId) return;
        if (!parentId.startsWith(`${currentKey}-`)) return;
        const nextKeys = [item.id, item.instanceKey].filter(Boolean) as string[];
        nextKeys.forEach((key) => {
          if (seen.has(key)) return;
          seen.add(key);
          queue.push(key);
        });
      });
    }

    return seen;
  };

  const isContainerBlocked = (
    containerId: string,
    ownerId: string | null,
    blockedKeys: Set<string>
  ) => {
    if (!containerId && !ownerId) return false;
    if (ownerId && blockedKeys.has(ownerId)) return true;
    for (const key of blockedKeys) {
      if (containerId.startsWith(`${key}-`)) return true;
    }
    return false;
  };

  const handleDragStart = (event: DragStartEvent) => {
    if (isCanvasInteractionLocked) {
      setActiveElement(undefined);
      return;
    }
    setOverlaySize(null);
    const activatorClientY = getActivatorClientY(event);
    const activatorClientX = getActivatorClientX(event);
    if (activatorClientY !== null) {
      pointerYRef.current = activatorClientY;
    }
    if (activatorClientX !== null) {
      pointerXRef.current = activatorClientX;
    }
    const initialRect = event.active.rect.current?.initial ?? event.active.rect.current?.translated;
    const activeIdStr = String(event.active.id);
    const isFromSource = activeIdStr.startsWith('source-');
    const domRect = !isFromSource
      ? document.querySelector<HTMLElement>(`[data-dnd-id="${activeIdStr}"]`)?.getBoundingClientRect()
      : null;
    const rectForOffset = domRect
      ? { left: domRect.left, top: domRect.top, width: domRect.width, height: domRect.height }
      : initialRect;

    if (activatorClientX !== null && activatorClientY !== null && rectForOffset) {
      grabOffsetRef.current = {
        x: activatorClientX - rectForOffset.left,
        y: activatorClientY - rectForOffset.top
      };
    } else {
      grabOffsetRef.current = null;
    }

    const dragData = event.active.data?.current as { element?: DataElement } | undefined;
    if (dragData?.element) {
      setActiveElement(dragData.element);
      prefetchParsleyPreview(dragData.element);
      if (rectForOffset) {
        setOverlaySize({ width: rectForOffset.width, height: rectForOffset.height });
      }
      return;
    }

    if (isFromSource) {
      const value = activeIdStr.replace('source-', '');

      const fromLayout = layoutColumns.find((el) => el.id === value);
      const fromDesigns = layoutDesigns.find((el) => el.id === value);
      const fromBlocks = blocks.find((el) => el.id === value);
      const fromElements = ELEMENTS.find((el) => el.id === value);

      const element = (fromLayout ?? fromDesigns ?? fromBlocks ?? fromElements) as
        | DataElement
        | undefined;
      setActiveElement(element);
      prefetchParsleyPreview(element);
    } else {
      const element = canvasElements.find((el) => el.id === activeIdStr);
      setActiveElement(element);
      prefetchParsleyPreview(element);
    }

    if (!isFromSource && rectForOffset) {
      setOverlaySize({ width: rectForOffset.width, height: rectForOffset.height });
    }
  };

  const handleDragOver = (event: DragOverEvent) => {
    if (isCanvasInteractionLocked) {
      setIndicator(undefined);
      return;
    }
    const { active, over } = event;

    if (!over) {
      setIndicator(undefined);
      return;
    }

    const overData = over.data?.current as { type?: string } | undefined;
    if (overData?.type === 'delete-zone') {
      setIndicator(undefined);
      return;
    }

    const activeIdStr = String(active.id);
    const isFromSource = activeIdStr.startsWith('source-');
    const activeItem = isFromSource
      ? undefined
      : canvasElements.find((item) => item.id === activeIdStr);
    const pointerInfo = getContainerInfoByPointer();
    const pointerContainerId = pointerInfo?.id || null;
    const overContainerId = getContainerId(over);
    const blockedKeys = getDescendantKeys(activeItem, canvasElements);
    const pointerInSelf =
      Boolean(pointerContainerId) &&
      isContainerBlocked(pointerContainerId ?? '', pointerInfo?.ownerId ?? null, blockedKeys);
    const targetContainerId = pointerInSelf
      ? overContainerId
      : resolvePreferredContainerId(pointerContainerId, overContainerId);
    if (!targetContainerId) {
      setIndicator(undefined);
      return;
    }
    if (isContainerBlocked(targetContainerId, getContainerOwner(over), blockedKeys)) {
      setIndicator(undefined);
      return;
    }

    const pointerY = getPointerY(event);
    const baseItems = isFromSource
      ? canvasElements
      : canvasElements.filter((item) => item.id !== activeIdStr);
    const targetIndex = getTargetIndexByPointer(baseItems, targetContainerId, pointerY);
    setIndicator({ containerId: targetContainerId, index: targetIndex });
  };

  const handleDragMove = (event: DragMoveEvent) => {
    if (isCanvasInteractionLocked) {
      setIndicator(undefined);
      return;
    }
    const { active, over } = event;
    const overData = over?.data?.current as { type?: string } | undefined;
    if (overData?.type === 'delete-zone' || String(over?.id) === 'delete-zone') {
      setIndicator(undefined);
      return;
    }

    const activeIdStr = String(active.id);
    const isFromSource = activeIdStr.startsWith('source-');
    const activeItem = isFromSource
      ? undefined
      : canvasElements.find((item) => item.id === activeIdStr);
    const pointerInfo = getContainerInfoByPointer();
    const pointerContainerId = pointerInfo?.id || null;
    const overContainerId = getContainerId(over);
    const blockedKeys = getDescendantKeys(activeItem, canvasElements);
    const pointerInSelf =
      Boolean(pointerContainerId) &&
      isContainerBlocked(pointerContainerId ?? '', pointerInfo?.ownerId ?? null, blockedKeys);
    const targetContainerId = pointerInSelf
      ? overContainerId
      : resolvePreferredContainerId(pointerContainerId, overContainerId);
    if (!targetContainerId) {
      setIndicator(undefined);
      return;
    }
    if (isContainerBlocked(targetContainerId, getContainerOwner(over), blockedKeys)) {
      setIndicator(undefined);
      return;
    }

    const activeData = active.data?.current as { type?: string } | undefined;
    const isFromDrop = activeData?.type === 'item';
    const baseItems = isFromDrop
      ? canvasElements.filter((item) => item.id !== activeIdStr)
      : canvasElements;
    const targetIndex = getTargetIndexByPointer(baseItems, targetContainerId, getPointerY(event));
    setIndicator({ containerId: targetContainerId, index: targetIndex });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setIndicator(undefined);
    grabOffsetRef.current = null;
    setOverlaySize(null);
    if (isCanvasInteractionLocked) {
      setActiveElement(undefined);
      return;
    }
    const { active, over } = event;

    if (!over) {
      setActiveElement(undefined);
      return;
    }

    const activeIdStr = String(active.id);
    const overIdStr = String(over.id);
    const activeData = active.data?.current as { type?: string } | undefined;
    const isFromSource = activeIdStr.startsWith('source-');
    const isFromDrop = activeData?.type === 'item';

    const pointerInfo = getContainerInfoByPointer();
    const pointerContainerId = pointerInfo?.id || null;
    const activeItem = isFromSource
      ? undefined
      : canvasElements.find((item) => item.id === activeIdStr);
    const overContainerId = getContainerId(over);
    const blockedKeys = getDescendantKeys(activeItem, canvasElements);
    const pointerInSelf =
      Boolean(pointerContainerId) &&
      isContainerBlocked(pointerContainerId ?? '', pointerInfo?.ownerId ?? null, blockedKeys);
    const targetContainerId = pointerInSelf
      ? overContainerId
      : resolvePreferredContainerId(pointerContainerId, overContainerId);

    const overData = over.data?.current as { type?: string } | undefined;
    if (overData?.type === 'delete-zone' || overIdStr === 'delete-zone') {
      if (!isFromSource) {
        setCanvasElements((items) => items.filter((item) => item.id !== activeIdStr));
      }
      setActiveElement(undefined);
      return;
    }

    if (!targetContainerId) {
      setActiveElement(undefined);
      return;
    }

    if (isFromSource) {
      setCanvasElements((items) => {
        const value = activeIdStr.replace('source-', '');

        const fromLayout = layoutColumns.find((el) => el.id === value);
        const fromDesigns = layoutDesigns.find((el) => el.id === value);
        const fromBlocks = blocks.find((el) => el.id === value);
        const fromElements = ELEMENTS.find((el) => el.id === value);

        const baseElement = (fromLayout ?? fromDesigns ?? fromBlocks ?? fromElements) as
          | DataElement
          | undefined;
        if (!baseElement) return items;

        const rowCount = baseElement.layoutRowLayouts?.length ?? 1;
        const rowLayouts = baseElement.layoutRowLayouts;
        const newItems =
          rowCount > 1
            ? Array.from({ length: rowCount }, (_value, rowIndex) => {
                const rowBase = rowLayouts
                  ? { ...baseElement, layoutRowIndex: rowIndex }
                  : baseElement;
                return createCanvasItem(rowBase, targetContainerId);
              })
            : [
                createCanvasItem(
                  rowLayouts ? { ...baseElement, layoutRowIndex: 0 } : baseElement,
                  targetContainerId
                )
              ];

        const targetIndex = getTargetIndexByPointer(
          items,
          targetContainerId,
          getPointerY(event)
        );
        return insertItemsAt(items, newItems, targetContainerId, targetIndex);
      });

      setActiveElement(undefined);
      return;
    }

    if (isFromDrop) {
      setCanvasElements((items) => {
        const activeIndex = items.findIndex((i) => i.id === activeIdStr);
        if (activeIndex === -1) return items;

        const currentActiveItem = items[activeIndex];
        const sourceContainerId = currentActiveItem.parentColumnId ?? 'canvas';

        if (sourceContainerId === targetContainerId && activeIdStr === overIdStr) return items;

        const nextBlockedKeys = getDescendantKeys(currentActiveItem, items);
        if (isContainerBlocked(targetContainerId, getContainerOwner(over), nextBlockedKeys)) {
          return items;
        }

        const withoutActive = items.filter((_, idx) => idx !== activeIndex);
        const targetIndex = getTargetIndexByPointer(
          withoutActive,
          targetContainerId,
          getPointerY(event)
        );
        const updatedActive: DataElement = {
          ...currentActiveItem,
          parentColumnId: targetContainerId
        };

        return insertItemAt(withoutActive, updatedActive, targetContainerId, targetIndex);
      });
    }

    setActiveElement(undefined);
  };

  const handleDragCancel = () => {
    if (isCanvasInteractionLocked) {
      setIndicator(undefined);
      setActiveElement(undefined);
      grabOffsetRef.current = null;
      setOverlaySize(null);
      return;
    }
    setIndicator(undefined);
    setActiveElement(undefined);
    grabOffsetRef.current = null;
    setOverlaySize(null);
  };

  return (
    <div className="min-h-screen bg-background p-4 text-foreground">
      <DndContext
        onDragOver={handleDragOver}
        onDragMove={handleDragMove}
        onDragEnd={handleDragEnd}
        onDragStart={handleDragStart}
        onDragCancel={handleDragCancel}
        collisionDetection={collisionDetection}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        sensors={isCanvasInteractionLocked ? [] : sensors}
        modifiers={isDraggingCanvasElement ? [] : [restrictToWindowEdges]}
      >
        <DeleteDropZone containerClassName="fixed inset-x-4 top-2 z-[60] pointer-events-none mx-auto max-w-[1600px]" />
        <div className="flex h-screen select-none">
          <div className="col-span-1">
            <SideNavigation />
          </div>
          <PropertiesSidebar />
          <main className="flex-1">
            <Canvas />
          </main>
        </div>
        <DragOverlay modifiers={[alignOverlayToCursor]}>
          {activeElement ? (
            <div className="pointer-events-none">
              <DragOverlayElement
                element={activeElement}
                variant={isDraggingCanvasElement ? 'canvas' : 'palette'}
                size={isDraggingCanvasElement ? overlaySize : null}
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
