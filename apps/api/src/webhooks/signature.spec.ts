import { isValidSignature, signatureFor } from './signature.js';

describe('assinatura do webhook', () => {
  const secret = 'segredo-de-teste';
  const ids = { dataId: 'ORD01ABC', requestId: 'req-1' };
  const header = signatureFor({ ...ids, ts: '1700000000' }, secret);

  it('aceita a assinatura certa, com o id como veio ou em minúsculas', () => {
    expect(isValidSignature(header, ids, secret)).toBe(true);
    const lower = signatureFor({ ...ids, dataId: 'ord01abc', ts: '1' }, secret);
    expect(isValidSignature(lower, ids, secret)).toBe(true);
  });

  it.each([
    ['sem cabeçalho', undefined, ids, secret],
    ['cabeçalho torto', 'v1=zz', ids, secret],
    ['outro id', header, { ...ids, dataId: 'ORD02' }, secret],
    ['outro request-id', header, { ...ids, requestId: 'req-2' }, secret],
    ['outra chave', header, ids, 'outra-chave'],
    ['ts trocado', header.replace('ts=1700000000', 'ts=1700000001'), ids, secret],
  ])('recusa %s', (_, value, signed, key) => {
    expect(isValidSignature(value, signed, key)).toBe(false);
  });
});
