import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import {
  type CurrentInstance,
  useCurrentInstance
} from '@/hooks/api/accounts/use-current-instance';
import { type CurrentItem } from '@/hooks/api/items/use-current-item';
import { useGetItems } from '@/hooks/api/items/use-get-items';
import { type CurrentModel, useCurrentModel } from '@/hooks/api/models/use-current-model';
import { useMemberAccess } from '@/hooks/api/staff/use-member-access';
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
  itemInput?: CurrentItem;
  setInputItem: (item?: CurrentItem) => void;
}

export default function ItemSelect({ instanceInput, modelInput, itemInput, setInputItem }: Props) {
  const query = useGetItems(instanceInput?.zuid, modelInput?.zuid, modelInput?.label);
  const { currentInstance } = useCurrentInstance();
  const { currentModel } = useCurrentModel();
  const memberAccess = useMemberAccess();
  const [open, setOpen] = useState(false);
  const accessScope = useMemo(() => {
    const value = (modelInput?.label ?? '').toLowerCase();
    if (value.includes('location')) return 'location';
    if (value.includes('division')) return 'division';
    if (value.includes('territor')) return 'territory';
    return null;
  }, [modelInput?.label]);

  const visibleItems = useMemo(() => {
    const items = query.data?.data ?? [];
    if (!accessScope) return items;
    if (!memberAccess.isSuccess) return [];
    if (!memberAccess.isMember) return [];
    const allowedSet =
      accessScope === 'location'
        ? memberAccess.allowedLocations
        : accessScope === 'division'
          ? memberAccess.allowedDivisions
          : memberAccess.allowedTerritories;
    if (allowedSet.size === 0) return [];
    return items.filter((item) => {
      if (allowedSet.has(item.meta.ZUID) || allowedSet.has(item.meta.masterZUID)) {
        return true;
      }
      const siblings = item.siblings ? Object.values(item.siblings) : [];
      return siblings.some((zuid) => allowedSet.has(zuid));
    });
  }, [
    query.data,
    accessScope,
    memberAccess.isSuccess,
    memberAccess.isMember,
    memberAccess.allowedLocations,
    memberAccess.allowedDivisions,
    memberAccess.allowedTerritories
  ]);

  useEffect(() => {
    if (!accessScope || !itemInput?.zuid) return;
    if (!memberAccess.isSuccess) return;
    if (!memberAccess.isMember) {
      setInputItem(undefined);
      return;
    }
    const stillVisible = visibleItems.some((item) => item.meta.ZUID === itemInput.zuid);
    if (!stillVisible) setInputItem(undefined);
  }, [
    accessScope,
    itemInput?.zuid,
    memberAccess.isSuccess,
    memberAccess.isMember,
    visibleItems,
    setInputItem
  ]);

  useEffect(() => {
    if (
      instanceInput?.zuid !== currentInstance?.zuid ||
      modelInput?.zuid !== currentModel?.zuid
    ) {
      setInputItem(undefined);
    }
  }, [
    instanceInput?.zuid,
    currentInstance?.zuid,
    modelInput?.zuid,
    currentModel?.zuid,
    setInputItem
  ]);
  return (
    <Popover
      modal
      open={open}
      onOpenChange={setOpen}
    >
      <PopoverTrigger
        disabled={query.isLoading || !modelInput}
        asChild
      >
        <Button
          variant="outline"
          size="lg"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between"
        >
          <p className="text-ellipsis overflow-hidden">
            {itemInput
              ? query.data?.data.find((item) => item.meta.ZUID === itemInput.zuid)?.web.metaTitle
              : 'Select Item...'}
          </p>
          <ChevronsUpDownIcon className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="overflow-auto w-[530px] p-0">
        <Command>
          <CommandInput placeholder="Search Model..." />
          <CommandList>
            <CommandEmpty>No Model found.</CommandEmpty>
            <CommandGroup>
              {visibleItems.map((item) => (
                <CommandItem
                  key={item.meta.ZUID}
                  value={`${item.web.metaTitle ?? ''} ${item.meta.ZUID}`}
                  onSelect={() => {
                    const title = item.web.metaTitle || item.meta.ZUID;
                    const isSameItem = itemInput?.zuid === item.meta.ZUID;
                    setInputItem({
                      name: isSameItem ? '' : title,
                      zuid: item.meta.ZUID,
                      path: item.web.path
                    });
                    setOpen(false);
                  }}
                >
                  <CheckIcon
                    className={cn(
                      'mr-2 h-4 w-4',
                      itemInput?.zuid === item.meta.ZUID ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {item.web.metaTitle}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
