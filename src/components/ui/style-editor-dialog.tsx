import { useEffect, useMemo, useState } from 'react';

import { Button } from './button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from './dialog';
import { Label } from './label';
import { CssCodeEditor } from './css-code-editor';

interface Props {
  id: string;
  value: string;
  label?: string;
  hint?: string;
  placeholder?: string;
  onApply: (next: string) => void;
}

const PREVIEW_MAX = 160;

export function StyleEditorDialog({
  id,
  value,
  label = 'Styles',
  hint = 'Inline CSS (e.g. color: #111; font-size: 18px;)',
  placeholder,
  onApply
}: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (open) {
      setDraft(value);
    }
  }, [open, value]);

  const previewText = useMemo(() => {
    const trimmed = value.trim();
    if (!trimmed) return 'No inline styles set.';
    if (trimmed.length <= PREVIEW_MAX) return trimmed;
    return `${trimmed.slice(0, PREVIEW_MAX)}…`;
  }, [value]);

  const handleApply = () => {
    onApply(draft);
    setOpen(false);
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs mb-1 font-semibold">{label}</Label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpen(true)}
        >
          Edit styles
        </Button>
      </div>
      <div
        id={id}
        className="rounded-md border border-border/70 bg-muted/40 px-3 py-2 text-xs text-muted-foreground whitespace-pre-wrap"
      >
        {previewText}
      </div>
      {hint && (
        <Label className="text-xs mt-1 text-muted-foreground">{hint}</Label>
      )}

      <Dialog
        open={open}
        onOpenChange={setOpen}
      >
        <DialogContent className="w-[min(64rem,calc(100vw-2rem))] max-w-[calc(100vw-2rem)] overflow-hidden sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{label} Editor</DialogTitle>
            <DialogDescription>
              Paste or type inline CSS declarations for this element.
            </DialogDescription>
          </DialogHeader>
          <div className="min-w-0">
            <CssCodeEditor
              value={draft}
              onChange={setDraft}
              height="300px"
            />
          </div>
          {placeholder && (
            <p className="text-xs text-muted-foreground">{placeholder}</p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleApply}
            >
              Apply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
