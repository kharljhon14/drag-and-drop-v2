import type { DataElement } from '@/const';
import { BlockPopover } from '../drag-and-drop/block-popover';
import { ColumnsPopover } from '../drag-and-drop/columns-popover';
import EmbedInputElement from '../drag-and-drop/embed-input-element';
import MediaInputElement from '../drag-and-drop/media-input-element';
import ParagraphInputElement from '../drag-and-drop/paragraph-input-element';
import TextInputElement from '../drag-and-drop/text-input-element';
import WYSIWYGElement from '../drag-and-drop/wysiwyg-element';

interface Props {
  element: DataElement;
}

export default function ElementSettingsPanel({ element }: Props) {
  const content = (() => {
    switch (element.type) {
      case 'text':
        return (
          <TextInputElement
            elementId={element.id}
            defaultValue={element.obj.content}
            mode="panel"
          />
        );
      case 'textarea':
        return (
          <ParagraphInputElement
            elementId={element.id}
            defaultValue={element.obj.content}
            mode="panel"
          />
        );
      case 'wysiwyg_basic':
        return (
          <WYSIWYGElement
            elementId={element.id}
            mode="panel"
          />
        );
      case 'image':
        return (
          <MediaInputElement
            elementId={element.id}
            kind="image"
            mode="panel"
          />
        );
      case 'video':
        return (
          <MediaInputElement
            elementId={element.id}
            kind="video"
            mode="panel"
          />
        );
      case 'embed':
        return (
          <EmbedInputElement
            elementId={element.id}
            mode="panel"
          />
        );
      case 'columns':
        return (
          <ColumnsPopover
            elementId={element.id}
            label={element.name || 'Columns'}
            mode="panel"
          />
        );
      case 'block':
        return (
          <BlockPopover
            elementId={element.id}
            label={element.name || 'Block'}
            mode="panel"
          />
        );
      default:
        return (
          <div className="rounded-xl border border-border/70 bg-background/70 p-4 text-sm text-muted-foreground">
            No editable settings for this element yet.
          </div>
        );
    }
  })();

  return (
    <div className="flex flex-col gap-3">
      {content}
    </div>
  );
}
