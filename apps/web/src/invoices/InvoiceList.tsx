import { Link, useSearchParams } from 'react-router';
import { Empty, ErrorNotice, FilterTabs, ListSkeleton, Pager } from '../components/page';
import { Row } from '../components/Row';
import { formatDay, formatMoney } from '../format';
import { useResource, type Page } from '../use-resource';
import { statusLabel, type Invoice, type InvoiceStatus } from './invoice';
import { StatusTag } from './StatusTag';

type Filter = InvoiceStatus | 'all';

const options: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'pending', label: 'Pendentes' },
  { value: 'overdue', label: 'Vencidas' },
  { value: 'paid', label: 'Pagas' },
  { value: 'canceled', label: 'Canceladas' },
];

/** Lista com filtro. Com `customerId`, mostra só as cobranças daquele cliente. */
export function InvoiceList({ customerId }: { customerId?: string }) {
  const [params, setParams] = useSearchParams();
  const chosen = params.get('status');
  const status = options.find(({ value }) => value === chosen)?.value ?? 'all';
  const query = new URLSearchParams({ page: params.get('page') ?? '1' });
  if (status !== 'all') query.set('status', status);
  if (customerId) query.set('customerId', customerId);
  const { data, error, reload } = useResource<Page<Invoice>>(`/invoices?${query}`);

  return (
    <>
      <div className="mt-6">
        <FilterTabs
          label="Situação"
          value={status}
          options={options}
          onChange={(value) => setParams({ status: value })}
        />
      </div>
      {error && <ErrorNotice message={error} onRetry={reload} />}
      {!data && !error && <ListSkeleton />}
      {data?.total === 0 && (
        <Empty>
          {status === 'all'
            ? 'Nenhuma cobrança ainda.'
            : `Nenhuma cobrança ${statusLabel[status].toLowerCase()}.`}
        </Empty>
      )}
      {data && data.items.length > 0 && (
        <ul className="border-line mt-6 border-t">
          {data.items.map((invoice, index) => (
            <Row key={invoice.id} index={index}>
              <div className="min-w-0 flex-1 basis-full sm:basis-52">
                <h3 className="truncate text-lg font-semibold">
                  <Link
                    to={`/cobrancas/${invoice.id}`}
                    className="hover:text-up underline-offset-4 transition-colors hover:underline"
                  >
                    Cobrança {invoice.number}
                  </Link>
                </h3>
                <p className="text-muted truncate">
                  {customerId ? 'Vence' : `${invoice.customer.name}, vence`} em{' '}
                  {formatDay(invoice.dueAt)}
                </p>
              </div>
              <div className="w-28">
                <StatusTag status={invoice.status} />
              </div>
              <p className="ml-auto text-right text-lg font-semibold tabular-nums sm:w-40">
                {formatMoney(invoice.amountCents)}
              </p>
            </Row>
          ))}
        </ul>
      )}
      {data && <Pager {...data} onChange={(page) => setParams({ status, page: String(page) })} />}
    </>
  );
}
