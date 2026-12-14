import { useEffect, useRef, useState } from 'react';

interface SearchFieldProps {
  label: string;
  initial: string;
  onSearch: (text: string) => void;
}

/** Espera a pessoa parar de digitar antes de buscar. */
export function SearchField({ label, initial, onSearch }: SearchFieldProps) {
  const [text, setText] = useState(initial);
  const notify = useRef(onSearch);
  const isFirst = useRef(true);

  useEffect(() => {
    notify.current = onSearch;
  });

  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    const { pathname } = window.location;
    const timer = setTimeout(() => {
      // Se a pessoa já saiu da página, a busca pendente a traria de volta.
      if (window.location.pathname === pathname) notify.current(text.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <input
      type="search"
      aria-label={label}
      placeholder={label}
      value={text}
      onChange={(event) => setText(event.target.value)}
      className="border-muted/60 hover:border-muted placeholder:text-muted w-full rounded-lg border bg-transparent px-3 py-2 transition-colors sm:w-80"
    />
  );
}
