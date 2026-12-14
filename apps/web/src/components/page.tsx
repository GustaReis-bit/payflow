import type { ReactNode } from 'react';
import { Button } from './Button';

interface PageHeaderProps {
  title: string;
  note?: ReactNode;
  action?: ReactNode;
}

export function PageHeader({ title, note, action }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
      <title>{`${title} · PayFlow`}</title>
      <div className="min-w-0">
        <h1 className="text-4xl leading-none font-bold tracking-tight text-balance wrap-anywhere md:text-5xl">
          {title}
        </h1>
        {note && <div className="text-muted mt-3 text-lg wrap-anywhere">{note}</div>}
      </div>
      {action && <div className="flex flex-wrap gap-3">{action}</div>}
    </div>
  );
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="border-down mt-8 flex flex-wrap items-center gap-4 rounded-lg border p-4"
    >
      <p className="flex-1">{message}</p>
      {onRetry && (
        <Button variant="quiet" onClick={onRetry}>
          Tentar de novo
        </Button>
      )}
    </div>
  );
}

export function ListSkeleton() {
  return (
    <div role="status" aria-label="Carregando" className="mt-8 space-y-3">
      {[0, 1, 2].map((row) => (
        <div key={row} className="bg-surface h-20 animate-pulse rounded-lg" />
      ))}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-muted border-line mt-8 border-y py-12 text-center">{children}</p>;
}

interface PagerProps {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}

export function Pager({ page, pageSize, total, onChange }: PagerProps) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  if (last === 1) return null;
  return (
    <nav aria-label="Páginas" className="mt-6 flex items-center justify-between gap-4">
      <Button variant="quiet" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Anterior
      </Button>
      <p className="text-muted tabular-nums">
        Página {page} de {last}
      </p>
      <Button variant="quiet" disabled={page >= last} onClick={() => onChange(page + 1)}>
        Próxima
      </Button>
    </nav>
  );
}

interface FilterTabsProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

export function FilterTabs<T extends string>({
  label,
  value,
  options,
  onChange,
}: FilterTabsProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="border-line text-muted hover:text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-canvas cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium transition-colors"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
