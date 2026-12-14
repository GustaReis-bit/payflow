import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useAuth, useUser } from '../auth/auth-context';
import { Button } from '../components/Button';
import { FormDialog } from '../components/FormDialog';
import { ErrorNotice, ListSkeleton, PageHeader } from '../components/page';
import { formatDay, formatMoney } from '../format';
import { useResource } from '../use-resource';
import { useSubmit } from '../use-submit';
import type { InvoiceDetail } from './invoice';
import { PixPanel } from './PixPanel';
import { StatusTag } from './StatusTag';
import { Timeline } from './Timeline';

export function InvoicePage() {
  const { id } = useParams();
  const canEdit = useUser().role !== 'viewer';
  const { data: invoice, error, reload, setData } = useResource<InvoiceDetail>(`/invoices/${id}`);
  const [canceling, setCanceling] = useState(false);

  if (error) return <ErrorNotice message={error} onRetry={reload} />;
  if (!invoice) return <ListSkeleton />;
  const isOpen = invoice.status === 'pending' || invoice.status === 'overdue';

  return (
    <>
      <PageHeader
        title={`Cobrança ${invoice.number}`}
        note={
          <>
            Para{' '}
            <Link
              to={`/clientes/${invoice.customer.id}`}
              className="text-ink underline underline-offset-4"
            >
              {invoice.customer.name}
            </Link>
          </>
        }
        action={
          canEdit &&
          isOpen && (
            <Button variant="quiet" onClick={() => setCanceling(true)}>
              Cancelar cobrança
            </Button>
          )
        }
      />
      <div className="mt-10 grid items-start gap-x-16 gap-y-12 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          <section aria-label="Itens" className="bg-surface border-line rounded-lg border">
            <div className="flex flex-wrap items-center justify-between gap-4 p-6">
              <p className="text-4xl font-bold tracking-tight tabular-nums wrap-anywhere">
                {formatMoney(invoice.amountCents)}
              </p>
              <StatusTag status={invoice.status} />
            </div>
            <ul className="border-line border-t border-dashed px-6">
              {invoice.items.map((item) => (
                <li
                  key={item.productId}
                  className="border-line flex flex-wrap justify-between gap-x-6 gap-y-1 border-b border-dashed py-4"
                >
                  <div className="min-w-0">
                    <p className="font-medium wrap-anywhere">{item.name}</p>
                    <p className="text-muted text-sm tabular-nums">
                      {item.quantity} × {formatMoney(item.unitPriceCents)}
                    </p>
                  </div>
                  <p className="ml-auto tabular-nums">
                    {formatMoney(item.unitPriceCents * item.quantity)}
                  </p>
                </li>
              ))}
            </ul>
            <p className="text-muted p-6">Vencimento em {formatDay(invoice.dueAt)}</p>
          </section>
          <PixPanel invoice={invoice} onChange={setData} />
        </div>
        <section aria-labelledby="historico">
          <h2 id="historico" className="text-2xl font-semibold">
            Histórico
          </h2>
          <Timeline invoice={invoice} />
        </section>
      </div>
      {canceling && (
        <CancelDialog
          invoice={invoice}
          onClose={() => setCanceling(false)}
          onCanceled={(saved) => {
            setData(saved);
            setCanceling(false);
          }}
        />
      )}
    </>
  );
}

interface CancelDialogProps {
  invoice: InvoiceDetail;
  onClose: () => void;
  onCanceled: (invoice: InvoiceDetail) => void;
}

function CancelDialog({ invoice, onClose, onCanceled }: CancelDialogProps) {
  const { call } = useAuth();
  const form = useSubmit(async () => {
    onCanceled(await call<InvoiceDetail>(`/invoices/${invoice.id}/cancel`, { method: 'POST' }));
  });
  return (
    <FormDialog
      title={`Cancelar a cobrança ${invoice.number}?`}
      submitLabel="Cancelar cobrança"
      form={form}
      onClose={onClose}
    >
      <p className="text-muted">
        {formatMoney(invoice.amountCents)} para {invoice.customer.name}. O cancelamento fica no
        histórico e não pode ser desfeito.
      </p>
    </FormDialog>
  );
}
