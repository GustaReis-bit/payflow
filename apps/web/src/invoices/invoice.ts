export type InvoiceStatus = 'pending' | 'overdue' | 'paid' | 'canceled';

export interface Invoice {
  id: string;
  number: number;
  customer: { id: string; name: string };
  amountCents: number;
  status: InvoiceStatus;
  dueAt: string;
  createdAt: string;
}

export interface InvoiceDetail extends Invoice {
  items: { productId: string; name: string; unitPriceCents: number; quantity: number }[];
  pix: {
    status: 'pending' | 'approved' | 'canceled' | 'expired' | 'failed';
    qrCode: string | null;
    expiresAt: string | null;
  } | null;
  history: { id: string; action: string; actorName: string | null; createdAt: string }[];
}

export const statusLabel: Record<InvoiceStatus, string> = {
  pending: 'Pendente',
  overdue: 'Vencida',
  paid: 'Paga',
  canceled: 'Cancelada',
};
