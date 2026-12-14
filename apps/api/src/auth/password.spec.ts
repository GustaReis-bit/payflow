import { hashPassword, verifyPassword } from './password.js';

describe('senha', () => {
  it('aceita a senha certa e recusa a errada', async () => {
    const hash = await hashPassword('senha-de-teste');
    await expect(verifyPassword(hash, 'senha-de-teste')).resolves.toBe(true);
    await expect(verifyPassword(hash, 'senha-de-testE')).resolves.toBe(false);
  });

  it('usa um salt novo a cada hash e não guarda a senha', async () => {
    const [a, b] = await Promise.all([hashPassword('igual'), hashPassword('igual')]);
    expect(a).not.toBe(b);
    expect(a).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(a).not.toContain('igual');
  });

  it('confere um hash gerado pela implementação de referência do Argon2', async () => {
    const hash =
      '$argon2id$v=19$m=65536,t=2,p=1$c29tZXNhbHQ$CTFhFdXPJO1aFaMaO6Mm5c8y7cJHAph8ArZWb2GRPPc';
    await expect(verifyPassword(hash, 'password')).resolves.toBe(true);
  });
});
