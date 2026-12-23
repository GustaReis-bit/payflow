import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import {
  Empty,
  ErrorNotice,
  FilterTabs,
  ListSkeleton,
  PageHeader,
  Pager,
} from '../components/page';
import { Row } from '../components/Row';
import { formatDateTime } from '../format';
import { useResource, type Page } from '../use-resource';

type EventStatus = 'received' | 'processed' | 'ignored' | 'failed';

interface WebhookEvent {
  id: string;
  topic: string;
  action: string;
  resourceId: string;
  status: EventStatus;
  attempts: number;
  lastError: string | null;
  receivedAt: string;
}

const label: Record<EventStatus, string> = {
  received: 'Na fila',
  processed: 'Processado',
  ignored: 'Ignorado',
  failed: 'Falhou',
};

const tone: Record<EventStatus, string> = {
  received: 'text-ink border-muted animate-pulse',
  processed: 'text-canvas bg-up border-up',
  ignored: 'text-muted border-line',
  failed: 'text-down border-down',
};

type Filter = EventStatus | 'all';
const options: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'received', label: 'Na fila' },
  { value: 'processed', label: 'Processados' },
  { value: 'ignored', label: 'Ignorados' },
  { value: 'failed', label: 'Com falha' },
];

const REFRESH_MS = 5000;

export function WebhooksPage() {
  const [params, setParams] = useSearchParams();
  const status = options.find(({ value }) => value === params.get('status'))?.value ?? 'all';
  const query = new URLSearchParams({ page: params.get('page') ?? '1' });
  if (status !== 'all') query.set('status', status);
  const { data, error, reload } = useResource<Page<WebhookEvent>>(`/webhooks/events?${query}`);

  // A fila anda sozinha: atualiza a lista enquanto a aba está visível.
  useEffect(() => {
    const timer = setInterval(() => document.hidden || reload(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload]);

  return (
    <>
      <PageHeader
        title="Webhooks"
        note="Avisos do Mercado Pago (sandbox). Cada um é conferido no gateway antes de mudar uma cobrança."
      />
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
      {data?.total === 0 && <Empty>Nenhum webhook por aqui ainda.</Empty>}
      {data && data.items.length > 0 && (
        <ul className="border-line mt-6 border-t">
          {data.items.map((event, index) => (
            <Row key={event.id} index={index}>
              <div className="min-w-0 flex-1 basis-full sm:basis-60">
                <h2 className="truncate text-lg font-semibold">{event.action || event.topic}</h2>
                <p className="text-muted truncate font-mono text-sm">{event.resourceId}</p>
                {event.lastError && event.status !== 'processed' && (
                  <p className="text-down mt-1 text-sm wrap-anywhere">{event.lastError}</p>
                )}
              </div>
              <span
                className={`inline-block rounded-md border px-2 py-0.5 text-sm font-medium ${tone[event.status]}`}
              >
                {label[event.status]}
              </span>
              <p className="text-muted ml-auto text-right text-sm tabular-nums sm:w-44">
                {formatDateTime(event.receivedAt)}
                <br />
                {event.attempts === 1 ? '1 tentativa' : `${event.attempts} tentativas`}
              </p>
            </Row>
          ))}
        </ul>
      )}
      {data && <Pager {...data} onChange={(page) => setParams({ status, page: String(page) })} />}
    </>
  );
}
