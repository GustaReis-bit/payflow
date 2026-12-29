import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const API = 'http://localhost:3100';
const password = 'senha-de-teste';

/** Regras do WCAG 2.2 nível AA. */
async function expectAccessible(page: Page) {
  // Espera as animações de entrada terminarem: no meio delas o contraste fica errado.
  await page.waitForTimeout(600);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const summary = violations.map(
    ({ id, nodes }) => `${id}: ${nodes.map((n) => n.target).join(' | ')}`,
  );
  expect(summary).toEqual([]);
}

test('login e status não têm violações de acessibilidade', async ({ page }) => {
  await page.goto('/entrar');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entrar');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Entrar' }).click(); // Mostra os erros dos campos.
  await expectAccessible(page);
  await page.goto('/status');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expectAccessible(page);
});

test('telas com a sessão aberta não têm violações de acessibilidade', async ({ page }) => {
  const id = Date.now();
  const { request } = page;
  const login = await request.post(`${API}/auth/login`, {
    data: { email: 'admin@example.com', password },
  });
  const headers = { Authorization: `Bearer ${(await login.json()).accessToken}` };
  const create = async (path: string, data: object = {}) =>
    (await request.post(`${API}${path}`, { headers, data })).json();
  const customer = await create('/customers', {
    name: `Mercado ${id}`,
    email: `mercado-${id}@example.com`,
    document: '529.982.247-25',
  });
  const product = await create('/products', { name: `Plano ${id}`, priceCents: 9900 });
  const invoice = await create('/invoices', {
    customerId: customer.id,
    dueAt: '2100-01-01',
    items: [{ productId: product.id, quantity: 2 }],
  });
  await create(`/invoices/${invoice.id}/pix`);

  for (const path of [
    '/',
    '/cobrancas',
    `/cobrancas/${invoice.id}`,
    '/cobrancas/nova',
    '/clientes',
    `/clientes/${customer.id}`,
    '/produtos',
    '/usuarios',
    '/webhooks',
  ]) {
    await test.step(path, async () => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectAccessible(page);
    });
  }

  await test.step('diálogo de novo cliente', async () => {
    await page.goto('/clientes');
    await page.getByRole('button', { name: 'Novo cliente' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectAccessible(page);
  });
});
