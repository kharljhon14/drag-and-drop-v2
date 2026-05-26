import { useNavigate, useRouterState } from '@tanstack/react-router';
import { type ComponentProps, type ReactNode, useMemo, useState } from 'react';

import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { type CurrentItem, useCurrentItem } from '@/hooks/api/items/use-current-item';
import { type CurrentModel, useCurrentModel } from '@/hooks/api/models/use-current-model';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { DEFAULT_INSTANCE_ID } from '@/lib/instance-config';
import { cn } from '@/lib/utils';

import { Button } from '../ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '../ui/dialog';
import ItemSelect from './item-select';
import ModelSelect from './model-select';

type ButtonProps = ComponentProps<typeof Button>;

interface Props {
  buttonClassName?: string;
  buttonLabel?: string;
  buttonLabelClassName?: string;
  buttonIcon?: ReactNode;
  buttonAriaLabel?: string;
  buttonSize?: ButtonProps['size'];
  buttonVariant?: ButtonProps['variant'];
}

const toSearchString = (search: unknown) => {
  if (typeof search === 'string') {
    return search ? (search.startsWith('?') ? search : `?${search}`) : '';
  }
  if (!search || typeof search !== 'object') return '';

  const entries: [string, string][] = Object.entries(search).flatMap(([key, value]) => {
    if (value === undefined || value === null) return [];
    if (Array.isArray(value)) {
      return value.map((entry) => [key, String(entry)] as [string, string]);
    }
    return [[key, String(value)] as [string, string]];
  });

  const searchString = new URLSearchParams(entries).toString();
  return searchString ? `?${searchString}` : '';
};

export default function InstanceModal({
  buttonClassName,
  buttonLabel = 'Select Content',
  buttonLabelClassName,
  buttonIcon,
  buttonAriaLabel,
  buttonSize = 'default',
  buttonVariant = 'default'
}: Props) {
  // Store Values
  const { currentInstance } = useCurrentInstance();
  const { currentModel, setCurrentModel } = useCurrentModel();
  const { currentItem, setCurrentItem } = useCurrentItem();
  const setCanvasElements = useCanvasElements((state) => state.setCanvasElements);
  const navigate = useNavigate();
  const currentSearch = useRouterState({
    select: (state) => state.location.search
  });
  const instanceForSelect = useMemo(
    () =>
      currentInstance ?? {
        name: 'Default Instance',
        zuid: DEFAULT_INSTANCE_ID,
        randomHash: ''
      },
    [currentInstance]
  );

  // Input Values
  const [open, setOpen] = useState(false);
  const [modelInput, setInputModel] = useState<CurrentModel | undefined>(currentModel);
  const [itemInput, setInputItem] = useState<CurrentItem | undefined>(currentItem);

  const disabled =
    !modelInput ||
    !itemInput ||
    (currentModel === modelInput && currentItem === itemInput);

  const handleSetInstance = async () => {
    setCurrentModel(modelInput);
    setCurrentItem(itemInput);
    setCanvasElements([], { markDirty: false });

    setOpen(false);

    if (modelInput && itemInput) {
      const searchString = toSearchString(currentSearch);
      navigate({
        to: `/${DEFAULT_INSTANCE_ID}/${modelInput.zuid}/${itemInput.zuid}${searchString}`
      });
    }
  };

  const handleOpenChange = (val: boolean) => {
    if (!val) {
      setInputModel(currentModel);
      setInputItem(currentItem);
    }

    setOpen(val);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
    >
      <DialogTrigger asChild>
        <Button
          className={cn('w-full', buttonClassName)}
          size={buttonSize}
          variant={buttonVariant}
          aria-label={buttonAriaLabel ?? buttonLabel}
        >
          {buttonIcon}
          {buttonLabel ? <span className={cn(buttonLabelClassName)}>{buttonLabel}</span> : null}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold">Choose Content</DialogTitle>
          <DialogDescription className="text-gray-600">
            Select a model and item to edit.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 overflow-auto space-y-2">
          <ModelSelect
            instanceInput={instanceForSelect}
            modelInput={modelInput}
            setInputModel={setInputModel}
          />
          <ItemSelect
            instanceInput={instanceForSelect}
            modelInput={modelInput}
            itemInput={itemInput}
            setInputItem={setInputItem}
          />
        </div>

        <div className="flex items-center justify-between mt-4">
          <DialogClose asChild>
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
          </DialogClose>
          <Button
            disabled={disabled}
            onClick={handleSetInstance}
          >
            Apply
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
