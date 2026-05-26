import { ArrowUpRight, Play, Square } from 'lucide-react';

import { usePagePreviewUrl } from '@/hooks/api/render/use-page-preview-url';
import { usePreviewMode } from '@/hooks/use-preview-mode';

import { Button } from './ui/button';

export default function PreviewButtons() {
  const previewUrl = usePagePreviewUrl();
  const { isPreviewing, togglePreview } = usePreviewMode();

  const canPreview = Boolean(previewUrl);

  return (
    <div className="flex items-center gap-1 rounded-full bg-background/80 p-1 shadow-sm">
      <Button
        size="icon-sm"
        variant="ghost"
        disabled={!canPreview}
        aria-pressed={isPreviewing}
        className={
          isPreviewing
            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-200'
            : undefined
        }
        onClick={() => {
          if (!canPreview) return;
          togglePreview();
        }}
        aria-label={isPreviewing ? 'Exit preview' : 'Preview page'}
      >
        {isPreviewing ? <Square /> : <Play />}
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        disabled={!canPreview}
        onClick={() => {
          if (!previewUrl) return;
          window.open(previewUrl, '_blank', 'noopener,noreferrer');
        }}
        aria-label="Open preview in new tab"
      >
        <ArrowUpRight />
      </Button>
    </div>
  );
}
