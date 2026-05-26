import { useEffect, useMemo } from 'react';

import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { useSelectedElement } from '@/hooks/drag-and-drop/use-selected-element';
import { cn } from '@/lib/utils';

import { propertiesPanelClass } from '../ui/sheet';
import ElementSettingsPanel from './element-settings-panel';

export default function PropertiesSidebar() {
  const { selectedElementId, setSelectedElementId } = useSelectedElement();
  const selectedElement = useCanvasElements(
    useMemo(
      () => (state) => state.canvasElements.find((item) => item.id === selectedElementId),
      [selectedElementId]
    )
  );

  useEffect(() => {
    if (selectedElementId && !selectedElement) {
      setSelectedElementId(undefined);
    }
  }, [selectedElementId, selectedElement, setSelectedElementId]);

  return (
    <aside
      className={cn(
        'fixed right-[var(--editor-panel-gap)] bottom-[var(--editor-panel-gap)] top-36 sm:top-16 z-40 hidden sm:block',
        propertiesPanelClass
      )}
    >
      <div className="flex h-full flex-col gap-4">
        <div className="flex items-center justify-between border-b border-border/70 pb-3">
          <p className="text-[11px] uppercase tracking-[0.32em] text-muted-foreground">
            Properties
          </p>
          {selectedElement && (
            <span className="rounded-full border border-border/70 bg-muted/40 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              {selectedElement.type.replace(/_/g, ' ')}
            </span>
          )}
        </div>
        {selectedElement ? (
          <ElementSettingsPanel
            key={selectedElement.id}
            element={selectedElement}
          />
        ) : (
          <div className="rounded-2xl border border-border/70 bg-background/70 p-4 text-sm text-muted-foreground">
            Select an element on the canvas to edit its properties.
          </div>
        )}
      </div>
    </aside>
  );
}
