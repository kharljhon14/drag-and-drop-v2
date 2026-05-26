import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react';
import { useState } from 'react';

import { type CurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useGetInstances } from '@/hooks/api/accounts/use-get-instances';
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
  inputValue?: CurrentInstance;
  setInputValue: (instance?: CurrentInstance | undefined) => void;
}
export default function InstanceSelect({ inputValue, setInputValue }: Props) {
  const query = useGetInstances();
  const [open, setOpen] = useState(false);

  return (
    <Popover
      modal
      open={open}
      onOpenChange={setOpen}
    >
      <PopoverTrigger
        disabled={query.isLoading}
        asChild
      >
        <Button
          variant="outline"
          size="lg"
          role="combobox"
          aria-expanded={open}
          className=" w-full justify-between"
        >
          {inputValue
            ? query.data?.data.find((instance) => instance.ZUID === inputValue.zuid)?.name
            : 'Select instance...'}
          <ChevronsUpDownIcon className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="overflow-auto w-[530px] p-0">
        <Command>
          <CommandInput placeholder="Search instance..." />
          <CommandList>
            <CommandEmpty>No instance found.</CommandEmpty>
            <CommandGroup>
              {query.data?.data.map((instance) => (
                <CommandItem
                  key={instance.ZUID}
                  value={instance.name}
                  onSelect={(currentValue) => {
                    setInputValue({
                      name: currentValue === inputValue?.name ? '' : currentValue,
                      zuid: instance.ZUID,
                      randomHash: instance.randomHashID
                    });
                    setOpen(false);
                  }}
                >
                  <CheckIcon
                    className={cn(
                      'mr-2 h-4 w-4',
                      inputValue?.zuid === instance.ZUID ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {instance.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
