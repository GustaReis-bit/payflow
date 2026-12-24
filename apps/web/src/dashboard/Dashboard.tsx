import { motion, useReducedMotion } from 'motion/react';
import { useSearchParams } from 'react-router';
import { AnimatedMoney } from '../components/AnimatedMoney';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { ErrorNotice, FilterTabs } from '../components/page';
import { dayFromNow, formatDay, formatMoney } from '../format';
import { Picker } from '../invoices/Picker';
import { useResource } from '../use-resource';

interface Total {
  count: number;
  cents: number;
}

interface Summary {
  received: Total;
  issued: Total;
  open: Total;
  overdue: Total;
  pixConversion: number | null;
  daily: { day: string; cents: number }[];
  topCustomers: { id: string; name: string; cents: number }[];
}

const presets = [
  { value: '7', label: '7 dias' },
  { value: '30', label: '30 dias' },
  { value: '90', label: '90 dias' },
  { value: 'custom', label: 'Outro período' },
] as const;
type Preset = (typeof presets)[number]['value'];

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Indicadores do período. Filtros ficam na URL, então o link pode ser compartilhado. */
export function Dashboard() {
  const [params, setParams] = useSearchParams();
  const to = params.get('ate') ?? dayFromNow(0);
  const from = params.get('de') ?? dayFromNow(-29);
  const customerId = params.get('cliente');
  const preset: Preset =
    presets.find(
      ({ value }) =>
        value !== 'custom' && to === dayFromNow(0) && from === dayFromNow(1 - Number(value)),
    )?.value ?? 'custom';

  const query = new URLSearchParams({ from, to });
  if (customerId) query.set('customerId', customerId);
  const { data, error, reload } = useResource<Summary>(`/dashboard?${query}`);

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  };
  const choosePreset = (value: Preset) => {
    if (value === 'custom') update({ de: from, ate: to, custom: '1' });
    else update({ de: dayFromNow(1 - Number(value)), ate: dayFromNow(0), custom: null });
  };
  const showDates = preset === 'custom' || params.has('custom');

  return (
    <section aria-labelledby="dashboard-title" className="mt-12">
      <h2 id="dashboard-title" className="text-2xl font-semibold">
        Painel
      </h2>
      <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-4">
        <FilterTabs
          label="Período"
          value={showDates ? 'custom' : preset}
          options={[...presets]}
          onChange={choosePreset}
        />
        {showDates && (
          <div className="flex flex-wrap gap-3">
            <Field
              label="De"
              type="date"
              value={from}
              max={to}
              onChange={(e) => e.target.value && update({ de: e.target.value })}
            />
            <Field
              label="Até"
              type="date"
              value={to}
              min={from}
              onChange={(e) => e.target.value && update({ ate: e.target.value })}
            />
          </div>
        )}
      </div>
      <div className="mt-4 max-w-md">
        {customerId ? (
          <p className="flex flex-wrap items-center gap-3">
            <span>
              Cliente: <strong>{params.get('nome') ?? 'selecionado'}</strong>
            </span>
            <Button variant="quiet" onClick={() => update({ cliente: null, nome: null })}>
              Ver todos
            </Button>
          </p>
        ) : (
          <details>
            <summary className="text-muted hover:text-ink w-fit cursor-pointer py-2 font-medium transition-colors">
              Filtrar por cliente
            </summary>
            <div className="mt-2">
              <Picker<{ id: string; name: string; email: string }>
                label="Buscar cliente"
                path="/customers"
                emptyText="Nenhum cliente encontrado."
                describe={(c) => ({ title: c.name, detail: c.email })}
                onPick={(c) => update({ cliente: c.id, nome: c.name })}
              />
            </div>
          </details>
        )}
      </div>

      {error && <ErrorNotice message={error} onRetry={reload} />}
      {!data && !error && (
        <div
          role="status"
          aria-label="Carregando indicadores"
          className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          {[0, 1, 2, 3].map((n) => (
            <div key={n} className="bg-surface h-28 animate-pulse rounded-lg" />
          ))}
        </div>
      )}
      {data && (
        <>
          <dl className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Recebido"
              total={data.received}
              detail={plural(data.received.count, 'pagamento', 'pagamentos')}
              tone="text-up"
              index={0}
            />
            <Stat
              label="Emitido"
              total={data.issued}
              detail={plural(data.issued.count, 'cobrança', 'cobranças')}
              index={1}
            />
            <Stat
              label="Em aberto agora"
              total={data.open}
              detail={plural(data.open.count, 'cobrança', 'cobranças')}
              index={2}
            />
            <Stat
              label="Vencido agora"
              total={data.overdue}
              detail={plural(data.overdue.count, 'cobrança', 'cobranças')}
              tone={data.overdue.count ? 'text-down' : undefined}
              index={3}
            />
          </dl>
          <p className="text-muted mt-3 text-sm">
            Conversão do PIX no período:{' '}
            <strong className="text-ink">
              {data.pixConversion === null
                ? 'nenhum PIX gerado'
                : `${Math.round(data.pixConversion * 100)}% dos PIX gerados foram pagos`}
            </strong>
            . "Em aberto" e "Vencido" mostram a situação de hoje.
          </p>
          <div className="mt-10 grid gap-10 lg:grid-cols-[2fr_1fr]">
            <DailyChart daily={data.daily} />
            <TopCustomers customers={data.topCustomers} />
          </div>
        </>
      )}
    </section>
  );
}

function Stat({
  label,
  total,
  detail,
  tone = '',
  index,
}: {
  label: string;
  total: Total;
  detail: string;
  tone?: string;
  index: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05, duration: 0.3 }}
      className="bg-surface border-line rounded-lg border p-5"
    >
      <dt className="text-muted font-medium">{label}</dt>
      <dd className={`mt-2 text-3xl font-bold tracking-tight ${tone}`}>
        <AnimatedMoney cents={total.cents} />
      </dd>
      <dd className="text-muted mt-1 text-sm">{detail}</dd>
    </motion.div>
  );
}

const CHART_HEIGHT = 160;

/** Barras em SVG puro. A tabela escondida dá os mesmos números ao leitor de tela. */
function DailyChart({ daily }: { daily: Summary['daily'] }) {
  const reduceMotion = useReducedMotion();
  const max = Math.max(...daily.map((d) => d.cents), 1);
  const width = daily.length * 10;
  const best = daily.reduce((a, b) => (b.cents > a.cents ? b : a), daily[0]!);
  return (
    <figure>
      <figcaption className="text-lg font-semibold">Recebido por dia</figcaption>
      <p className="text-muted text-sm">
        {best.cents
          ? `Melhor dia: ${formatDay(best.day)}, ${formatMoney(best.cents)}`
          : 'Nenhum pagamento no período.'}
      </p>
      <svg
        viewBox={`0 0 ${width} ${CHART_HEIGHT}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        className="border-line mt-4 h-44 w-full border-b"
      >
        {daily.map((d, i) => {
          const height = (d.cents / max) * (CHART_HEIGHT - 4);
          return (
            <motion.rect
              key={d.day}
              x={i * 10 + 1.5}
              width={7}
              y={CHART_HEIGHT - height}
              height={height}
              rx={1.5}
              className="fill-up"
              style={{ originY: 1, transformBox: 'fill-box' }}
              initial={reduceMotion ? false : { scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ delay: Math.min(i, 30) * 0.015, duration: 0.4, ease: 'easeOut' }}
            >
              <title>{`${formatDay(d.day)}: ${formatMoney(d.cents)}`}</title>
            </motion.rect>
          );
        })}
      </svg>
      <div className="text-muted mt-2 flex justify-between text-sm tabular-nums" aria-hidden="true">
        <span>{formatDay(daily[0]!.day)}</span>
        <span>{formatDay(daily.at(-1)!.day)}</span>
      </div>
      <table className="sr-only">
        <caption>Recebido por dia</caption>
        <thead>
          <tr>
            <th>Dia</th>
            <th>Recebido</th>
          </tr>
        </thead>
        <tbody>
          {daily
            .filter((d) => d.cents)
            .map((d) => (
              <tr key={d.day}>
                <td>{formatDay(d.day)}</td>
                <td>{formatMoney(d.cents)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </figure>
  );
}

function TopCustomers({ customers }: { customers: Summary['topCustomers'] }) {
  const max = customers[0]?.cents ?? 1;
  return (
    <div>
      <h3 className="text-lg font-semibold">Clientes que mais pagaram</h3>
      {customers.length === 0 ? (
        <p className="text-muted mt-2 text-sm">Nenhum pagamento no período.</p>
      ) : (
        <ol className="mt-4 space-y-4">
          {customers.map((c, i) => (
            <li key={c.id}>
              <div className="flex justify-between gap-4">
                <span className="truncate">{c.name}</span>
                <span className="tabular-nums">{formatMoney(c.cents)}</span>
              </div>
              <div className="bg-surface mt-1.5 h-1.5 rounded-full">
                <motion.div
                  className="bg-up h-full rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${(c.cents / max) * 100}%` }}
                  transition={{ delay: i * 0.06, duration: 0.5, ease: 'easeOut' }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
