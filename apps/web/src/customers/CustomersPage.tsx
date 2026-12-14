import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useUser } from '../auth/auth-context';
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
import { useResource, type Page } from '../use-resource';
import type { Customer } from './customer';
import { CustomerDialog } from './CustomerDialog';

export function CustomersPage() {
  const canEdit = useUser().role !== 'viewer';
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(false);

  const search = params.get('search') ?? '';
  const archived = params.get('archived') === 'true' ? 'true' : 'false';
  const page = params.get('page') ?? '1';
  const query = new URLSearchParams({ search, archived, page });
  const { data, error, reload } = useResource<Page<Customer>>(`/customers?${query}`);

  return (
    <>
      <PageHeader
        title="Clientes"
        action={canEdit && <Button onClick={() => setCreating(true)}>Novo cliente</Button>}
      />
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <SearchField
          label="Buscar por nome ou e-mail"
          initial={search}
          onSearch={(text) => setParams({ search: text, archived }, { replace: true })}
        />
        <FilterTabs
          label="Situação"
          value={archived}
          options={[
            { value: 'false', label: 'Ativos' },
            { value: 'true', label: 'Arquivados' },
          ]}
          onChange={(value) => setParams({ search, archived: value })}
        />
      </div>

      {error && <ErrorNotice message={error} onRetry={reload} />}
      {!data && !error && <ListSkeleton />}
      {data?.total === 0 && (
        <Empty>
          {search
            ? `Nenhum cliente encontrado para "${search}".`
            : archived === 'true'
              ? 'Nenhum cliente arquivado.'
              : 'Nenhum cliente ainda. Cadastre o primeiro para criar uma cobrança.'}
        </Empty>
      )}
      {data && data.items.length > 0 && (
        <ul className="border-line mt-8 border-t">
          {data.items.map((customer, index) => (
            <Row key={customer.id} index={index}>
              <div className="min-w-0 flex-1 basis-60">
                <h2 className="truncate text-lg font-semibold">
                  <Link
                    to={`/clientes/${customer.id}`}
                    className="hover:text-up underline-offset-4 transition-colors hover:underline"
                  >
                    {customer.name}
                  </Link>
                </h2>
                <p className="text-muted truncate">{customer.email}</p>
              </div>
              <p className="text-muted font-mono text-sm">
                {customer.document ?? 'Documento ilegível'}
              </p>
            </Row>
          ))}
        </ul>
      )}
      {data && (
        <Pager {...data} onChange={(next) => setParams({ search, archived, page: String(next) })} />
      )}
      {creating && (
        <CustomerDialog
          onClose={() => setCreating(false)}
          onSaved={({ id }) => navigate(`/clientes/${id}`)}
        />
      )}
    </>
  );
}
