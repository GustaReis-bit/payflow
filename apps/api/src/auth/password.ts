import { argon2, randomBytes, timingSafeEqual, type Argon2Parameters } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(argon2);

// Parâmetros mínimos recomendados pelo OWASP para Argon2id.
const MEMORY_KIB = 19456;
const PASSES = 2;
const PARALLELISM = 1;

const toBase64 = (buffer: Buffer) => buffer.toString('base64').replace(/=+$/, '');

/** Gera o hash no formato PHC, que guarda os parâmetros e permite aumentá-los no futuro. */
export async function hashPassword(password: string): Promise<string> {
  const nonce = randomBytes(16);
  const params: Argon2Parameters = {
    message: password,
    nonce,
    memory: MEMORY_KIB,
    passes: PASSES,
    parallelism: PARALLELISM,
    tagLength: 32,
  };
  const tag = await derive('argon2id', params);
  const cost = `m=${MEMORY_KIB},t=${PASSES},p=${PARALLELISM}`;
  return `$argon2id$v=19$${cost}$${toBase64(nonce)}$${toBase64(tag)}`;
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  const match = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([^$]+)\$([^$]+)$/.exec(hash);
  if (!match) throw new Error('Hash de senha em formato desconhecido');
  const [, memory, passes, parallelism, nonce, tag] = match;
  const expected = Buffer.from(tag!, 'base64');
  const actual = await derive('argon2id', {
    message: password,
    nonce: Buffer.from(nonce!, 'base64'),
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
    tagLength: expected.length,
  });
  return timingSafeEqual(actual, expected);
}
