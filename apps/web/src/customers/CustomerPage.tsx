import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { jsonBody } from '../api';
import { useAuth, useUser } from '../auth/auth-context';
import { Button } from '../components/Button';
import { ErrorNotice, ListSkeleton, PageHeader } from '../components/page';
import { InvoiceList } from '../invoices/InvoiceList';
import { messageOf, useResource } from '../use-resource';
import type { Customer } from './customer';
import { CustomerDialog } from './CustomerDialog';

export function CustomerPage() {
  const { id } = useParams();
  const { call } = useAuth();
  const canEdit = useUser().role !== 'viewer';
  const { data: customer, error, reload, setData } = useResource<Customer>(`/customers/${id}`);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function toggleArchived() {
    setSaving(true);
    setSaveError(null);
    try {
      const data = { archived: !customer?.archived };
      setData(await call<Customer>(`/customers/${id}`, jsonBody('PATCH', data)));
    } catch (reason) {
      setSaveError(messageOf(reason));
    } finally {
      setSaving(false);
    }
  }

  if (error) return <ErrorNotice message={error} onRetry={reload} />;
  if (!customer) return <ListSkeleton />;

  return (
    <>
      <PageHeader
        title={customer.name}
        note={customer.archived ? 'Arquivado. Reative para criar novas cobranças.' : undefined}
        action={
          canEdit && (
            <>
              <Button variant="quiet" onClick={() => setEditing(true)}>
                Editar
              </Button>
              <Button variant="quiet" disabled={saving} onClick={toggleArchived}>
                {customer.archived ? 'Reativar' : 'Arquivar'}
              </Button>
              {!customer.archived && (
                <Link
                  to={`/cobrancas/nova?cliente=${customer.id}`}
                  className="bg-ink text-canvas hover:bg-up rounded-lg px-4 py-2 text-sm font-semibold transition-colors"
                >
                  Nova cobrança
                </Link>
              )}
            </>
          )
        }
      />
      {saveError && <ErrorNotice message={saveError} />}
      <dl className="border-line mt-8 grid gap-x-8 gap-y-4 border-y py-5 sm:grid-cols-3">
        {[
          ['E-mail', customer.email],
          ['Telefone', customer.phone ?? 'Não informado'],
          ['CPF ou CNPJ', customer.document ?? 'Documento ilegível'],
        ].map(([term, value]) => (
          <div key={term} className="min-w-0">
            <dt className="text-muted text-sm">{term}</dt>
            <dd className={`mt-1 wrap-anywhere ${term === 'CPF ou CNPJ' ? 'font-mono' : ''}`}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <h2 className="mt-12 text-2xl font-semibold">Cobranças</h2>
      <InvoiceList customerId={customer.id} />
      {editing && (
        <CustomerDialog
          customer={customer}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            setData(saved);
            setEditing(false);
          }}
        />
      )}
    </>
  );
}
