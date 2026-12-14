import { motion } from 'motion/react';
import { formatDateTime, formatDay } from '../format';
import type { InvoiceDetail } from './invoice';

const actionLabel: Record<string, string> = {
  'invoice.created': 'Cobrança criada',
  'invoice.pix_created': 'PIX de teste gerado',
  'invoice.pix_expired': 'PIX expirou',
  'invoice.paid': 'Pagamento confirmado',
  'invoice.canceled': 'Cobrança cancelada',
};

interface Step {
  key: string;
  title: string;
  detail: string;
  tone: 'done' | 'late' | 'waiting';
}

function stepsOf({ history, status, dueAt }: InvoiceDetail): Step[] {
  const steps: Step[] = history.map(({ id, action, actorName, createdAt }) => ({
    key: id,
    title: actionLabel[action] ?? action,
    detail: actorName
      ? `${formatDateTime(createdAt)}, por ${actorName}`
      : formatDateTime(createdAt),
    tone: 'done',
  }));
  if (status === 'overdue') {
    steps.push({ key: 'late', title: 'Venceu', detail: formatDay(dueAt), tone: 'late' });
  }
  if (status === 'pending' || status === 'overdue') {
    const detail = status === 'pending' ? `Vence em ${formatDay(dueAt)}` : 'Ainda em aberto';
    steps.push({ key: 'waiting', title: 'Aguardando pagamento', detail, tone: 'waiting' });
  }
  return steps;
}

const dot = {
  done: 'bg-up border-up',
  late: 'bg-down border-down',
  waiting: 'bg-canvas border-muted',
};

/** O trecho até o pagamento fica vivo enquanto a cobrança está em aberto. */
export function Timeline({ invoice }: { invoice: InvoiceDetail }) {
  const steps = stepsOf(invoice);
  return (
    <ol className="mt-6">
      {steps.map(({ key, title, detail, tone }, index) => {
        const next = steps[index + 1];
        return (
          <motion.li
            key={key}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.15 * index, duration: 0.3 }}
            className="relative pb-9 pl-8 last:pb-0"
          >
            <span
              aria-hidden="true"
              className={`absolute top-1.5 left-0 size-3.5 rounded-full border-2 ${dot[tone]}`}
            />
            {next && (
              <svg
                aria-hidden="true"
                viewBox="0 0 4 100"
                preserveAspectRatio="none"
                className="absolute top-6 left-[5px] h-[calc(100%-1.5rem)] w-1"
              >
                <path
                  d="M2 0 V100"
                  strokeWidth={2}
                  className={next.tone === 'late' ? 'stroke-down' : 'stroke-line'}
                />
                {next.tone === 'waiting' && (
                  <path
                    d="M2 0 V100"
                    strokeWidth={3}
                    strokeDasharray="22 78"
                    className="animate-flow stroke-up"
                  />
                )}
              </svg>
            )}
            <h3 className="font-semibold">{title}</h3>
            <p className="text-muted text-sm">{detail}</p>
          </motion.li>
        );
      })}
    </ol>
  );
}
