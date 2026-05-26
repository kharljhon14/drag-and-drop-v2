import { Monitor, Smartphone, Tablet } from 'lucide-react';

import { useToggleCanvasScreen } from '@/hooks/use-toggle-canvas-screen';
import { cn } from '@/lib/utils';

import { Button } from './ui/button';

export default function ScreenToggle() {
  const { canvasSize, setCanvas } = useToggleCanvasScreen();
  const viewports = [
    { key: 'desktop' as const, label: 'Desktop', icon: Monitor },
    { key: 'tablet' as const, label: 'Tablet', icon: Tablet },
    { key: 'mobile' as const, label: 'Mobile', icon: Smartphone }
  ];

  return (
    <div className="flex items-center rounded-full border border-border/70 bg-background/90 p-1 shadow-sm">
      {viewports.map((viewport) => {
        const Icon = viewport.icon;
        return (
          <Button
            key={viewport.key}
            variant="ghost"
            size="icon-sm"
            onClick={() => setCanvas(viewport.key)}
            aria-label={`${viewport.label} viewport`}
            title={viewport.label}
            className={cn(
              'rounded-full',
              canvasSize === viewport.key
                && 'bg-foreground text-background hover:bg-foreground/90'
            )}
          >
            <Icon />
          </Button>
        );
      })}
    </div>
  );
}
