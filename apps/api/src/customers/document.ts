import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** Deixa só letras e números, como no cadastro da Receita. */
export const normalizeDocument = (value: string) => value.replace(/[.\-/\s]/g, '').toUpperCase();

/** Dígito verificador módulo 11. O CNPJ alfanumérico usa o código ASCII menos 48. */
function checkDigit(base: string, maxWeight: number): number {
  let sum = 0;
  let weight = 2;
  for (const char of [...base].reverse()) {
    sum += (char.charCodeAt(0) - 48) * weight;
    weight = weight === maxWeight ? 2 : weight + 1;
  }
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

/** Aceita CPF e CNPJ (numérico ou alfanumérico), já normalizados. */
export function isValidDocument(document: string): boolean {
  const isCpf = /^\d{11}$/.test(document);
  const isCnpj = /^[0-9A-Z]{12}\d{2}$/.test(document);
  if ((!isCpf && !isCnpj) || /^(.)\1+$/.test(document)) return false;
  const maxWeight = isCpf ? 11 : 9;
  const base = document.slice(0, -2);
  const first = checkDigit(base, maxWeight);
  const second = checkDigit(base + first, maxWeight);
  return document.endsWith(`${first}${second}`);
}

export function maskDocument(document: string): string {
  return document.length === 11
    ? `***.***.**${document.slice(8, 9)}-${document.slice(9)}`
    : `**.***.***/****-${document.slice(12)}`;
}

/** Formato guardado: versão.iv.tag.texto, em base64url. A versão permite trocar a chave depois. */
export function encryptDocument(document: string, keyHex: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, Buffer.from(keyHex, 'hex'), iv, {
    authTagLength: TAG_BYTES,
  });
  const text = Buffer.concat([cipher.update(document, 'utf8'), cipher.final()]);
  const parts = [iv, cipher.getAuthTag(), text].map((part) => part.toString('base64url'));
  return ['v1', ...parts].join('.');
}

export function decryptDocument(stored: string, keyHex: string): string {
  const [version, iv, tag, text] = stored.split('.');
  if (version !== 'v1' || !iv || !tag || !text)
    throw new Error('Documento em formato desconhecido');
  const key = Buffer.from(keyHex, 'hex');
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'base64url'), {
    authTagLength: TAG_BYTES,
  });
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return decipher.update(text, 'base64url', 'utf8') + decipher.final('utf8');
}
