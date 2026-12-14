import type { Prisma } from '../generated/prisma/client.js';

interface AuditEntry {
  actorUserId: string;
  action:
    | 'user.updated'
    | 'customer.created'
    | 'customer.updated'
    | 'product.created'
    | 'product.updated'
    | 'invoice.created'
    | 'invoice.canceled';
  targetId: string;
  /** Nunca inclua dados pessoais: registre quais campos mudaram, não os valores. */
  metadata?: Prisma.InputJsonObject;
}

/** Recebe a transação da própria mudança: ou as duas são gravadas, ou nenhuma. */
export async function recordAudit(
  tx: Prisma.TransactionClient,
  { metadata = {}, ...entry }: AuditEntry,
): Promise<void> {
  const targetType = entry.action.split('.')[0]!;
  await tx.auditLog.create({ data: { ...entry, targetType, metadata } });
}
