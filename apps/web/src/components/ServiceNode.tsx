import { AnimatePresence, motion } from 'motion/react';
import type { Reading, ServiceName, Status } from '../health/check-health';
import { HISTORY_SIZE, type Sample } from '../health/use-health';

const label: Record<Status, string> = {
  checking: 'Verificando',
  up: 'No ar',
  down: 'Fora do ar',
  unknown: 'Sem leitura',
};

const tone: Record<Status, { text: string; border: string; fill: string }> = {
  checking: { text: 'text-muted', border: 'border-line', fill: 'bg-muted' },
  up: { text: 'text-up', border: 'border-line', fill: 'bg-up' },
  down: { text: 'text-down', border: 'border-down', fill: 'bg-down' },
  unknown: { text: 'text-muted', border: 'border-line', fill: 'bg-muted' },
};

const milliseconds = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** Escala logarítmica: 1 ms e 500 ms cabem na mesma altura sem sumir. */
function barScale({ status, latencyMs = 0 }: Reading) {
  if (status !== 'up') return 1;
  return Math.min(1, 0.15 + Math.log10(1 + latencyMs) / 3.5);
}

interface ServiceNodeProps {
  name: ServiceName;
  title: string;
  role: string;
  history: Sample[];
}

export function ServiceNode({ name, title, role, history }: ServiceNodeProps) {
  const reading: Reading = history.at(-1)?.snapshot[name] ?? { status: 'checking' };
  const { text, border } = tone[reading.status];

  return (
    <article
      data-testid={name}
      className={`bg-surface w-full rounded-lg border p-4 transition-colors duration-500 ${border}`}
    >
      <h2 className="text-lg leading-tight font-semibold">{title}</h2>
      <p className="text-muted text-sm">{role}</p>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={reading.status}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className={`font-semibold ${text}`}
          >
            {label[reading.status]}
          </motion.p>
        </AnimatePresence>
        {reading.latencyMs !== undefined && (
          <p className="text-muted font-mono text-sm tabular-nums">
            {milliseconds.format(reading.latencyMs)} ms
          </p>
        )}
      </div>

      <div
        aria-hidden="true"
        className="mt-3 flex h-8 items-end justify-end gap-0.5 overflow-hidden"
      >
        {history.map(({ id, snapshot }) => (
          // Dois elementos: o de fora desliza, o de dentro cresce a partir da base.
          <motion.span
            key={id}
            layout="position"
            style={{ width: `${100 / HISTORY_SIZE}%` }}
            className="h-full"
          >
            <motion.span
              initial={{ scaleY: 0 }}
              animate={{ scaleY: barScale(snapshot[name]) }}
              style={{ originY: 1 }}
              className={`block h-full rounded-xs ${tone[snapshot[name].status].fill} ${snapshot[name].status === 'unknown' ? 'opacity-25' : ''}`}
            />
          </motion.span>
        ))}
      </div>
    </article>
  );
}
