import { expect, test, type Page } from '@playwright/test';

// Usa a API e o banco de testes reais (ver apps/api/test/e2e-server.js).
const password = 'senha-de-teste';
const heading = (page: Page) => page.getByRole('heading', { level: 1 });

async function register(page: Page, name: string) {
  const email = `${name.toLowerCase()}-${Date.now()}@example.com`;
  await page.goto('/criar-conta');
  await page.getByLabel('Nome').fill(name);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(heading(page)).toHaveText(`Olá, ${name}`);
  return email;
}

async function login(page: Page, email: string, secret = password) {
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(secret);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

test('cria conta, mantém a sessão ao recarregar e sai em todas as abas', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL('/entrar');
  await register(page, 'Ana');
  await expect(page.locator('[aria-current="true"]')).toContainText('Leitor');
  await expect(page.getByRole('link', { name: 'Usuários' })).toHaveCount(0);

  await page.reload();
  await expect(heading(page)).toHaveText('Olá, Ana');
  // Nada de token onde um script injetado possa ler.
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  expect(await page.evaluate(() => document.cookie)).toBe('');

  const other = await page.context().newPage();
  await other.goto('/');
  await expect(heading(other)).toHaveText('Olá, Ana');
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL('/entrar');
  await expect(other).toHaveURL('/entrar');
  await page.reload();
  await expect(page).toHaveURL('/entrar');
});

test('várias abas renovando juntas não derrubam a sessão', async ({ page }) => {
  await register(page, 'Bia');
  const tabs = [page, await page.context().newPage(), await page.context().newPage()];
  await Promise.all(tabs.map((tab) => tab.goto('/')));
  for (const tab of tabs) await expect(heading(tab)).toHaveText('Olá, Bia');
  await Promise.all(tabs.map((tab) => tab.reload()));
  for (const tab of tabs) await expect(heading(tab)).toHaveText('Olá, Bia');
});

test('mostra os erros e leva o foco ao primeiro campo inválido', async ({ page }) => {
  await page.goto('/criar-conta');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByLabel('Nome')).toBeFocused();
  await expect(page.getByLabel('Nome')).toHaveAccessibleDescription('Informe o nome');

  await page.getByRole('link', { name: 'Entrar' }).click();
  await expect(page.getByLabel('Nome')).toHaveCount(0);
  await login(page, 'ninguem@example.com');
  await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos');
  await expect(page.getByLabel('E-mail')).toHaveValue('ninguem@example.com');
});

test('administrator muda o papel e o acesso de outra pessoa', async ({ page, browser }) => {
  const visitor = await (await browser.newContext()).newPage();
  const email = await register(visitor, 'Caio');

  await page.goto('/usuarios');
  await login(page, 'admin@example.com');
  await expect(heading(page)).toHaveText('Usuários');
  const row = page.getByRole('listitem').filter({ hasText: email });

  await row.getByRole('combobox').selectOption({ label: 'Operador' });
  await expect(row.getByRole('combobox')).toBeEnabled();
  await visitor.reload();
  await expect(visitor.locator('[aria-current="true"]')).toContainText('Operador');

  await row.getByRole('button', { name: 'Desativar Caio' }).click();
  await expect(row).toContainText('Desativado');
  await visitor.reload();
  await expect(visitor).toHaveURL('/entrar');
});
