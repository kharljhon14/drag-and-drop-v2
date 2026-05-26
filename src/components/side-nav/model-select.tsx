import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react';
import { useEffect, useState } from 'react';

import {
  type CurrentInstance,
  useCurrentInstance
} from '@/hooks/api/accounts/use-current-instance';
import { type CurrentModel } from '@/hooks/api/models/use-current-model';
import { useGetEditableModels } from '@/hooks/api/models/use-get-editable-models';
import { cn } from '@/lib/utils';

import { Button } from '../ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '../ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';

interface Props {
  instanceInput?: CurrentInstance;
  modelInput?: CurrentModel;
  setInputModel: (model?: CurrentModel) => void;
}

export default function ModelSelect({ instanceInput, modelInput, setInputModel }: Props) {
  const query = useGetEditableModels(instanceInput?.zuid);
  const { currentInstance } = useCurrentInstance();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (instanceInput?.zuid !== currentInstance?.zuid) {
      setInputModel(undefined);
    }
  }, [instanceInput?.zuid, currentInstance?.zuid, setInputModel]);

  return (
    <Popover
      modal
      open={open}
      onOpenChange={setOpen}
    >
      <PopoverTrigger
        disabled={query.isLoading || !instanceInput?.zuid}
        asChild
      >
        <Button
          variant="outline"
          size="lg"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between"
        >
          {modelInput
            ? query.data?.data.find((model) => model.ZUID === modelInput.zuid)?.label ??
              modelInput.label
            : 'Select Model...'}

          <ChevronsUpDownIcon className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="overflow-auto w-[530px] p-0">
        <Command>
          <CommandInput placeholder="Search Model..." />
          <CommandList>
            <CommandEmpty>No Model found.</CommandEmpty>
            <CommandGroup>
              {query.data?.data.map((model) => {
                const permission = query.permissionsByModel?.[model.ZUID];
                const canUpdate = permission?.canUpdate ?? true;

                if (model.type !== 'dataset' && model.type !== 'block') {
                  return (
                    <CommandItem
                      key={model.ZUID}
                      value={model.label}
                      onSelect={(currentValue) => {
                        setInputModel({
                          label: currentValue === modelInput?.label ? '' : currentValue,
                          zuid: model.ZUID,
                          canRead: permission?.canRead ?? true,
                          canUpdate
                        });
                        setOpen(false);
                      }}
                    >
                      <CheckIcon
                        className={cn(
                          'mr-2 h-4 w-4',
                          modelInput?.zuid === model.ZUID ? 'opacity-100' : 'opacity-0'
                        )}
                      />
                      {model.label}
                    </CommandItem>
                  );
                }
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
