import { useState } from 'react';
import { SearchField } from '../components/SearchField';
import { useResource, type Page } from '../use-resource';

interface PickerProps<T> {
  label: string;
  /** Endereço da lista, ex.: /customers */
  path: string;
  emptyText: string;
  describe: (item: T) => { title: string; detail: string };
  exclude?: string[];
  onPick: (item: T) => void;
}

const MAX_RESULTS = 5;

/** Busca na API e oferece os primeiros resultados como botões. */
export function Picker<T extends { id: string }>({
  label,
  path,
  emptyText,
  describe,
  exclude = [],
  onPick,
}: PickerProps<T>) {
  const [search, setSearch] = useState('');
  const { data, error } = useResource<Page<T>>(`${path}?${new URLSearchParams({ search })}`);
  const results = data?.items.filter(({ id }) => !exclude.includes(id)).slice(0, MAX_RESULTS);

  return (
    <div>
      <SearchField label={label} initial="" onSearch={setSearch} />
      {error && (
        <p role="alert" className="text-down mt-3">
          {error}
        </p>
      )}
      <p role="status" className="sr-only">
        {results && `${results.length} opções`}
      </p>
      {results?.length === 0 && <p className="text-muted mt-3">{emptyText}</p>}
      <ul aria-label={label} className="mt-2">
        {results?.map((item) => {
          const { title, detail } = describe(item);
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onPick(item)}
                className="hover:bg-surface -mx-3 flex w-[calc(100%+1.5rem)] cursor-pointer flex-wrap justify-between gap-x-4 rounded-lg px-3 py-2.5 text-left transition-colors"
              >
                <span className="font-medium wrap-anywhere">{title}</span>
                <span className="text-muted wrap-anywhere">{detail}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {data && data.total > MAX_RESULTS && (
        <p className="text-muted mt-2 text-sm">Há mais opções. Use a busca para encontrá-las.</p>
      )}
    </div>
  );
}
