import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { InputActionMeta, MultiValue } from 'react-select';
import CreatableSelect from 'react-select/creatable';

import { useClassListSettings } from '../../hooks/api/settings/use-class-list-settings';
import { useHeadtagClasses } from '../../hooks/api/settings/use-headtag-classes';
import { useDebouncedCallback } from '../../hooks/use-debounced-callback';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Label } from '../ui/label';

interface Props {
  id: string;
  value: string;
  onChange: (value: string) => void;
  label?: string;
  hint?: string;
}

type Option = { value: string; label: string };
type OptionWithSearch = Option & { search: string };

const normalizeTokens = (raw: string) =>
  raw
    .split(/[\s,]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);

const uniq = (values: string[]) => Array.from(new Set(values));

const toOptions = (values: string[]): OptionWithSearch[] =>
  values.map((value) => ({ value, label: value, search: value.toLowerCase() }));

const toOptionList = (values: string[]): Option[] =>
  values.map((value) => ({ value, label: value }));

const MAX_OPTIONS = 1200;

export default function ClassSelector({
  id,
  value,
  onChange,
  label = 'Classes',
  hint = 'Space-separated class names'
}: Props) {
  const classListQuery = useClassListSettings();
  const headtagClassesQuery = useHeadtagClasses();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const filterCacheRef = useRef(new Map<string, OptionWithSearch[]>());
  const debouncedSetSearch = useDebouncedCallback(
    (nextValue: string) => setDebouncedSearch(nextValue),
    120
  );

  const suggestionSource = useMemo(() => {
    const settingsClasses = classListQuery.data ?? [];
    if (settingsClasses.length > 0) return 'settings';
    return 'css';
  }, [classListQuery.data]);

  const suggestionClasses = useMemo(() => {
    const settingsClasses = classListQuery.data ?? [];
    if (settingsClasses.length > 0) return settingsClasses;
    return headtagClassesQuery.data ?? [];
  }, [classListQuery.data, headtagClassesQuery.data]);

  const isLoading =
    classListQuery.isLoading
    || (suggestionSource === 'css' && headtagClassesQuery.isLoading);

  const options = useMemo(() => {
    const classes = suggestionClasses ?? [];
    return toOptions(uniq(classes.filter(Boolean)).sort());
  }, [suggestionClasses]);

  const selectedTokens = useMemo(() => uniq(normalizeTokens(value)), [value]);
  const selectedOptions = useMemo(() => toOptionList(selectedTokens), [selectedTokens]);

  useEffect(() => {
    filterCacheRef.current.clear();
  }, [options]);

  const filteredOptions = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase();
    if (!query) return options;
    const cached = filterCacheRef.current.get(query);
    if (cached) return cached;
    const result = options.filter((option) => option.search.includes(query));
    if (filterCacheRef.current.size > 200) {
      filterCacheRef.current.clear();
    }
    filterCacheRef.current.set(query, result);
    return result;
  }, [debouncedSearch, options]);

  const visibleOptions = useMemo(() => {
    if (filteredOptions.length <= MAX_OPTIONS) return filteredOptions;
    return filteredOptions.slice(0, MAX_OPTIONS);
  }, [filteredOptions]);

  const selectableOptions = useMemo(
    () => visibleOptions.filter((option) => !selectedTokens.includes(option.value)),
    [selectedTokens, visibleOptions]
  );

  const handleAddToken = useCallback((token: string) => {
    const nextToken = token.trim();
    if (!nextToken) return;
    const nextTokens = uniq([...selectedTokens, nextToken]);
    onChange(nextTokens.join(' '));
    setSearch('');
    setDebouncedSearch('');
    debouncedSetSearch.cancel();
  }, [debouncedSetSearch, onChange, selectedTokens]);

  const handleChange = useCallback((nextValue: MultiValue<Option>) => {
    const nextTokens = uniq(nextValue.map((option) => option.value));
    onChange(nextTokens.join(' '));
    setSearch('');
    setDebouncedSearch('');
    debouncedSetSearch.cancel();
  }, [debouncedSetSearch, onChange]);

  const handleCreate = useCallback((inputValue: string) => {
    const createdTokens = normalizeTokens(inputValue);
    if (createdTokens.length === 0) return;
    const nextTokens = uniq([...selectedTokens, ...createdTokens]);
    onChange(nextTokens.join(' '));
    setSearch('');
    setDebouncedSearch('');
    debouncedSetSearch.cancel();
  }, [debouncedSetSearch, onChange, selectedTokens]);

  const clearAll = useCallback(() => {
    onChange('');
    setSearch('');
    setDebouncedSearch('');
    debouncedSetSearch.cancel();
  }, [debouncedSetSearch, onChange]);

  const handleInputChange = useCallback((inputValue: string, meta: InputActionMeta) => {
    if (meta.action === 'input-change') {
      setSearch(inputValue);
      debouncedSetSearch.run(inputValue);
    } else if (meta.action === 'menu-close') {
      setSearch('');
      setDebouncedSearch('');
      debouncedSetSearch.cancel();
    }
    return inputValue;
  }, [debouncedSetSearch]);

  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if (event.key !== 'Enter') return;
    const nextSearch = search.trim();
    if (!nextSearch) return;
    event.preventDefault();

    const exactMatch = selectableOptions.find(
      (option) => option.value.toLowerCase() === nextSearch.toLowerCase()
    );
    if (exactMatch) {
      handleAddToken(exactMatch.value);
      return;
    }

    handleCreate(nextSearch);
  }, [handleAddToken, handleCreate, search, selectableOptions]);

  return (
    <div>
      <Label
        htmlFor={id}
        className="text-xs mb-1 font-semibold"
      >
        {label}
      </Label>
      <div className="flex flex-col gap-2">
        <CreatableSelect
          inputId={id}
          unstyled
          isMulti
          isClearable
          closeMenuOnSelect={false}
          openMenuOnFocus={false}
          value={selectedOptions}
          options={visibleOptions}
          isLoading={isLoading}
          onChange={handleChange}
          onCreateOption={handleCreate}
          inputValue={search}
          onInputChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder="Type or paste class names..."
          formatCreateLabel={(inputValue) => `Add "${inputValue}"`}
          filterOption={() => true}
          menuIsOpen={false}
          classNames={{
            control: (state) =>
              cn(
                'min-h-9 w-full rounded-md border border-input bg-transparent px-2 py-1 text-sm shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-ring/50 focus-within:ring-[3px]',
                state.isFocused && 'border-ring ring-ring/50 ring-[3px]'
              ),
            valueContainer: () => 'flex flex-wrap gap-1 py-0',
            input: () => 'text-sm text-foreground',
            placeholder: () => 'text-muted-foreground',
            multiValue: () =>
              'inline-flex items-center gap-1 rounded-md border border-border/70 bg-muted/40 px-2 py-1 text-xs text-muted-foreground',
            multiValueLabel: () => 'text-xs',
            multiValueRemove: () => 'text-muted-foreground hover:text-foreground',
            indicatorsContainer: () => 'gap-1',
            dropdownIndicator: () => 'text-muted-foreground hover:text-foreground',
            clearIndicator: () => 'text-muted-foreground hover:text-foreground',
            indicatorSeparator: () => 'hidden',
            menu: () => 'mt-2 rounded-md border border-border/70 bg-background shadow-lg',
            menuList: () => 'p-1',
            option: (state) =>
              cn(
                'cursor-pointer rounded-sm px-3 py-2 text-sm',
                state.isFocused && 'bg-muted/60',
                state.isSelected && 'bg-muted/60 text-foreground'
              ),
            noOptionsMessage: () => 'px-3 py-2 text-xs text-muted-foreground',
            loadingMessage: () => 'px-3 py-2 text-xs text-muted-foreground',
            menuPortal: () => 'z-50'
          }}
        />
        {search.trim().length > 0 && selectableOptions.length > 0 && (
          <div className="rounded-md border border-border/70 bg-background shadow-sm max-h-56 overflow-auto">
            {selectableOptions.slice(0, 30).map((option) => (
              <button
                key={option.value}
                type="button"
                className="flex w-full items-center px-3 py-2 text-sm text-left hover:bg-primary/10"
                onMouseDown={(event) => {
                  event.preventDefault();
                  handleAddToken(option.value);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
        {search.trim().length > 0 && selectableOptions.length === 0 && (
          <div className="rounded-md border border-dashed border-border/70 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            No matching classes.
          </div>
        )}
        {selectedTokens.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-muted-foreground"
              onClick={clearAll}
            >
              Clear all
            </Button>
          </div>
        )}
        {isLoading && (
          <p className="text-xs text-muted-foreground">
            {suggestionSource === 'settings'
              ? 'Loading class list settings...'
              : 'Loading classes from CSS...'}
          </p>
        )}
        {filteredOptions.length > MAX_OPTIONS && (
          <p className="text-xs text-muted-foreground">
            Showing first {MAX_OPTIONS} of {filteredOptions.length} matches. Keep typing to
            narrow.
          </p>
        )}
        {classListQuery.isSuccess && suggestionSource === 'settings' && options.length === 0 && (
          <p className="text-xs text-muted-foreground">
            No classes found in class list settings yet.
          </p>
        )}
        {classListQuery.isSuccess && suggestionSource === 'css' && options.length === 0 && (
          <p className="text-xs text-muted-foreground">
            No classes found in CSS yet. Add class list settings for faster suggestions.
          </p>
        )}
      </div>
      <Label
        htmlFor={id}
        className="text-xs mt-1 text-muted-foreground"
      >
        {hint}
      </Label>
    </div>
  );
}
