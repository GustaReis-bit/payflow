import {
  decryptDocument,
  encryptDocument,
  isValidDocument,
  maskDocument,
  normalizeDocument,
} from './document.js';

const key = 'ab'.repeat(32);

describe('documento', () => {
  it.each([
    ['CPF', '529.982.247-25'],
    ['CNPJ numérico', '11.222.333/0001-81'],
    ['CNPJ alfanumérico (exemplo da Receita)', '12.abc.345/01de-35'],
  ])('aceita %s válido', (_, value) => {
    expect(isValidDocument(normalizeDocument(value))).toBe(true);
  });

  it.each(['52998224724', '11111111111', '11222333000180', '12ABC34501DE36', '123', ''])(
    'recusa %p',
    (value) => expect(isValidDocument(value)).toBe(false),
  );

  it('mostra só os últimos dígitos', () => {
    expect(maskDocument('52998224725')).toBe('***.***.**7-25');
    expect(maskDocument('11222333000181')).toBe('**.***.***/****-81');
  });

  it('cifra de um jeito diferente a cada vez e recupera o original', () => {
    const a = encryptDocument('52998224725', key);
    expect(a).not.toContain('52998224725');
    expect(a).not.toBe(encryptDocument('52998224725', key));
    expect(decryptDocument(a, key)).toBe('52998224725');
  });

  it('recusa conteúdo adulterado ou chave errada', () => {
    const stored = encryptDocument('52998224725', key);
    const parts = stored.split('.');
    parts[3] = Buffer.from('00000000000').toString('base64url');
    expect(() => decryptDocument(parts.join('.'), key)).toThrow();
    expect(() => decryptDocument(stored, 'cd'.repeat(32))).toThrow();
  });
});
