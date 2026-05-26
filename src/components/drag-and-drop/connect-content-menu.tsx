import { useMemo, useState } from 'react';

import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useCurrentModel } from '@/hooks/api/models/use-current-model';
import { useGetEditableModels } from '@/hooks/api/models/use-get-editable-models';
import { useGetModelFields } from '@/hooks/api/models/use-get-model-fields';
import { buildParsleyBinding } from '@/lib/parsley-binding';
import { cn } from '@/lib/utils';
import type { Model, ModelField } from '@/types/model';

import { Button } from '../ui/button';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList
} from '../ui/command';
import { Label } from '../ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '../ui/select';

interface Props {
  fieldTypes: string[];
  onSelect: (parsley: string, meta: { model?: Model; field: ModelField }) => void;
  disabled?: boolean;
  onlyCurrentModel?: boolean;
}

const normalizeType = (field?: ModelField) =>
  String(field?.type ?? field?.dataType ?? field?.data_type ?? field?.datatype ?? '').toLowerCase();

const normalizeFieldKey = (field?: ModelField) =>
  String(field?.name ?? field?.key ?? '').trim();

const normalizeFieldLabel = (field?: ModelField) =>
  String(field?.label ?? field?.name ?? field?.key ?? '').trim();

const expandType = (type: string) => {
  const normalized = type.toLowerCase();
  if (normalized === 'image' || normalized === 'images') return ['image', 'images'];
  if (normalized === 'video' || normalized === 'videos') return ['video', 'videos'];
  if (
    normalized === 'wysiwyg' ||
    normalized === 'wysiwyg_basic' ||
    normalized === 'wysiwyg_advanced' ||
    normalized === 'article_writer' ||
    normalized === 'rich' ||
    normalized === 'markdown' ||
    normalized === 'richtext'
  ) {
    return [
      'wysiwyg',
      'wysiwyg_basic',
      'wysiwyg_advanced',
      'article_writer',
      'rich',
      'markdown',
      'richtext'
    ];
  }
  return [normalized];
};

export default function ConnectContentMenu({
  fieldTypes,
  onSelect,
  disabled,
  onlyCurrentModel
}: Props) {
  const { currentInstance } = useCurrentInstance();
  const { currentModel } = useCurrentModel();
  const modelsQuery = useGetEditableModels(currentInstance?.zuid);
  const models = useMemo(() => modelsQuery.data?.data ?? [], [modelsQuery.data]);

  const initialModel = useMemo(() => {
    if (currentModel?.zuid) {
      return models.find((model) => model.ZUID === currentModel.zuid) ?? models[0];
    }
    return models[0];
  }, [currentModel?.zuid, models]);

  const [open, setOpen] = useState(false);
  const [selectedModelZuid, setSelectedModelZuid] = useState(initialModel?.ZUID ?? '');
  const [search, setSearch] = useState('');

  const selectedModel = useMemo(() => {
    if (onlyCurrentModel) {
      if (!currentModel?.zuid) return undefined;
      return models.find((model) => model.ZUID === currentModel.zuid);
    }
    if (!selectedModelZuid) return initialModel;
    return models.find((model) => model.ZUID === selectedModelZuid) ?? initialModel;
  }, [selectedModelZuid, models, initialModel, onlyCurrentModel, currentModel?.zuid]);

  const modelZuid = selectedModel?.ZUID ?? currentModel?.zuid;
  const fieldsQuery = useGetModelFields(currentInstance?.zuid, modelZuid);

  const allowedTypes = useMemo(
    () => new Set(fieldTypes.flatMap((type) => expandType(type))),
    [fieldTypes]
  );

  const filteredFields = useMemo(() => {
    const fields = fieldsQuery.data?.data ?? [];
    return fields.filter((field) => {
      if (!field) return false;
      const type = normalizeType(field);
      const label = normalizeFieldLabel(field).toLowerCase();
      const key = normalizeFieldKey(field).toLowerCase();
      const matchesType = type && allowedTypes.has(type);
      const matchesSearch = !search || label.includes(search) || key.includes(search);
      return matchesType && matchesSearch;
    });
  }, [fieldsQuery.data?.data, allowedTypes, search]);

  const handleSelectField = (field: ModelField) => {
    if (!modelZuid) return;

    const fieldName = normalizeFieldKey(field);
    if (!fieldName) return;

    const isCurrent = modelZuid === currentModel?.zuid;
    const fieldType = normalizeType(field);
    const parsley = buildParsleyBinding({
      modelName: selectedModel?.name ?? 'this',
      fieldName,
      isCurrentModel: isCurrent,
      useImageHelper: fieldType === 'images' || fieldType === 'image'
    });

    onSelect(parsley, { model: selectedModel, field });
    setOpen(false);
  };

  return (
    <div>
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) setSearch('');
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || modelsQuery.isLoading}
          >
            Connect Content
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[320px] p-2"
        >
          <div className="space-y-2">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Model</Label>
              {onlyCurrentModel ? (
                <div className="rounded-md border border-border/70 bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                  {selectedModel?.label ?? currentModel?.label ?? 'Current model'}
                </div>
              ) : (
                <Select
                  value={selectedModel?.ZUID ?? ''}
                  onValueChange={(value) => setSelectedModelZuid(value)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select model" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {models.map((model) => (
                        <SelectItem
                          key={model.ZUID}
                          value={model.ZUID}
                        >
                          {model.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="rounded-md border border-border/70">
              <Command>
                <CommandInput
                  placeholder="Search fields..."
                  value={search}
                  onValueChange={setSearch}
                />
                <CommandList className="max-h-64 overflow-auto">
                  <CommandEmpty>
                    {fieldsQuery.isLoading
                      ? 'Loading fields...'
                      : !modelZuid
                        ? 'Current model not available.'
                        : 'No matching fields.'}
                  </CommandEmpty>
                  {filteredFields.map((field) => (
                    <CommandItem
                      key={field.ZUID}
                      value={normalizeFieldLabel(field)}
                      onSelect={() => handleSelectField(field)}
                    >
                      <span className={cn('text-sm')}>{normalizeFieldLabel(field)}</span>
                    </CommandItem>
                  ))}
                </CommandList>
              </Command>
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
