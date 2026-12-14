import { statusLabel, type InvoiceStatus } from './invoice';

const tone: Record<InvoiceStatus, string> = {
  pending: 'text-ink border-muted',
  overdue: 'text-down border-down',
  paid: 'text-canvas bg-up border-up',
  canceled: 'text-muted border-line line-through',
};

export function StatusTag({ status }: { status: InvoiceStatus }) {
  return (
    <span
      className={`inline-block rounded-md border px-2 py-0.5 text-sm font-medium ${tone[status]}`}
    >
      {statusLabel[status]}
    </span>
  );
}
