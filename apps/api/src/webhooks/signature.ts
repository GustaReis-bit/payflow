import { createHmac, timingSafeEqual } from 'node:crypto';

interface Signed {
  dataId: string;
  requestId: string;
  ts: string;
}

/** Texto assinado pelo Mercado Pago, na mesma ordem do SDK oficial (src/utils/webhook). */
const manifest = ({ dataId, requestId, ts }: Signed) =>
  `id:${dataId};request-id:${requestId};ts:${ts};`;

const hmac = (text: string, secret: string) =>
  createHmac('sha256', secret).update(text).digest('hex');

/** Monta um cabeçalho x-signature válido. Usado pelos testes no lugar do Mercado Pago. */
export const signatureFor = (signed: Signed, secret: string) =>
  `ts=${signed.ts},v1=${hmac(manifest(signed), secret)}`;

/**
 * Confere o cabeçalho `x-signature: ts=...,v1=...` com a chave secreta do painel.
 * shortcut: não recusa assinaturas antigas (a documentação diverge sobre a unidade de ts);
 * repetir uma notificação velha não causa efeito, porque o estado vem sempre do gateway.
 */
export function isValidSignature(
  header: string | undefined,
  { dataId, requestId }: Omit<Signed, 'ts'>,
  secret: string,
): boolean {
  const fields = new Map(
    (header ?? '').split(',').map((part) => {
      const at = part.indexOf('=');
      return [part.slice(0, at).trim(), part.slice(at + 1).trim()] as const;
    }),
  );
  const ts = fields.get('ts');
  const v1 = fields.get('v1');
  if (!ts || !v1 || !/^[0-9a-f]{64}$/i.test(v1) || !dataId || !requestId) return false;
  const received = Buffer.from(v1.toLowerCase(), 'hex');
  // A documentação pede o id em minúsculas; o SDK usa como veio. Aceita os dois.
  return [dataId, dataId.toLowerCase()].some((id) =>
    timingSafeEqual(
      received,
      Buffer.from(hmac(manifest({ dataId: id, requestId, ts }), secret), 'hex'),
    ),
  );
}
