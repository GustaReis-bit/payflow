import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { jsonBody } from '../api';
import { useAuth, useUser } from '../auth/auth-context';
import { Button } from '../components/Button';
import {
  Empty,
  ErrorNotice,
  FilterTabs,
  ListSkeleton,
  PageHeader,
  Pager,
} from '../components/page';
import { Row } from '../components/Row';
import { SearchField } from '../components/SearchField';
import { formatMoney } from '../format';
import { messageOf, useResource, type Page } from '../use-resource';
import type { Product } from './product';
import { ProductDialog } from './ProductDialog';

export function ProductsPage() {
  const { call } = useAuth();
  const canEdit = useUser().role !== 'viewer';
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const search = params.get('search') ?? '';
  const status = params.get('status') === 'inactive' ? 'inactive' : 'active';
  const page = params.get('page') ?? '1';
  const query = new URLSearchParams({ search, status, page });
  const { data, error, reload } = useResource<Page<Product>>(`/products?${query}`);

  async function toggleStatus(product: Product) {
    setSavingId(product.id);
    setSaveError(null);
    try {
      const next = product.status === 'active' ? 'inactive' : 'active';
      await call(`/products/${product.id}`, jsonBody('PATCH', { status: next }));
      reload();
    } catch (reason) {
      setSaveError(messageOf(reason));
    } finally {
      setSavingId(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Produtos"
        action={canEdit && <Button onClick={() => setEditing('new')}>Novo produto</Button>}
      />
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <SearchField
          label="Buscar por nome"
          initial={search}
          onSearch={(text) => setParams({ search: text, status }, { replace: true })}
        />
        <FilterTabs
          label="Situação"
          value={status}
          options={[
            { value: 'active', label: 'Ativos' },
            { value: 'inactive', label: 'Inativos' },
          ]}
          onChange={(value) => setParams({ search, status: value })}
        />
      </div>

      {saveError && <ErrorNotice message={saveError} />}
      {error && <ErrorNotice message={error} onRetry={reload} />}
      {!data && !error && <ListSkeleton />}
      {data?.total === 0 && (
        <Empty>
          {search
            ? `Nenhum produto encontrado para "${search}".`
            : status === 'inactive'
              ? 'Nenhum produto inativo.'
              : 'Nenhum produto ainda. Cadastre o primeiro para criar uma cobrança.'}
        </Empty>
      )}
      {data && data.items.length > 0 && (
        <ul className="border-line mt-8 border-t">
          {data.items.map((product, index) => (
            <Row key={product.id} index={index}>
              <div className="min-w-0 flex-1 basis-60">
                <h2 className="truncate text-lg font-semibold">{product.name}</h2>
                {product.description && (
                  <p className="text-muted line-clamp-2 wrap-anywhere">{product.description}</p>
                )}
              </div>
              <p className="text-lg font-semibold tabular-nums">
                {formatMoney(product.priceCents)}
              </p>
              {canEdit && (
                <div className="flex gap-3">
                  <Button
                    variant="quiet"
                    aria-label={`Editar ${product.name}`}
                    onClick={() => setEditing(product)}
                  >
                    Editar
                  </Button>
                  <Button
                    variant="quiet"
                    disabled={savingId === product.id}
                    aria-label={`${product.status === 'active' ? 'Desativar' : 'Reativar'} ${product.name}`}
                    onClick={() => toggleStatus(product)}
                    className="w-24"
                  >
                    {product.status === 'active' ? 'Desativar' : 'Reativar'}
                  </Button>
                </div>
              )}
            </Row>
          ))}
        </ul>
      )}
      {data && (
        <Pager {...data} onChange={(next) => setParams({ search, status, page: String(next) })} />
      )}
      {editing && (
        <ProductDialog
          product={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </>
  );
}
