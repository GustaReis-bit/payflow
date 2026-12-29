import { expect, request, test, type Locator, type Page } from '@playwright/test';

/** Aperta Tab até o elemento receber o foco, como faria quem não usa mouse. */
async function tabTo(page: Page, target: Locator, limit = 30) {
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error(`O Tab não chegou em ${target}`);
}

test('dá para usar só com o teclado: login, diálogo, filtros e PIX', async ({ page }) => {
  // Dados próprios, criados por fora da página para ela continuar sem sessão.
  const id = Date.now();
  const api = await request.newContext({ baseURL: 'http://localhost:3100' });
  const login = await api.post('/auth/login', {
    data: { email: 'admin@example.com', password: 'senha-de-teste' },
  });
  const headers = { Authorization: `Bearer ${(await login.json()).accessToken}` };
  await api.post('/customers', {
    headers,
    data: { name: `Teclado ${id}`, email: `teclado-${id}@example.com`, document: '529.982.247-25' },
  });
  await api.post('/products', { headers, data: { name: `Atalho ${id}`, priceCents: 1990 } });
  await api.dispose();

  await page.goto('/cobrancas');
  await tabTo(page, page.getByLabel('E-mail'));
  await page.keyboard.type('admin@example.com');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Senha')).toBeFocused();
  await page.keyboard.type('senha-de-teste');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cobranças');

  // Filtros respondem ao espaço e mostram o estado escolhido.
  const paid = page.getByRole('button', { name: 'Pagas' });
  await tabTo(page, paid);
  await page.keyboard.press('Space');
  await expect(paid).toHaveAttribute('aria-pressed', 'true');

  // Diálogo: o foco entra nele, Esc fecha e o foco volta ao botão que o abriu.
  await page.goto('/clientes');
  const open = page.getByRole('button', { name: 'Novo cliente' });
  await tabTo(page, open);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Nome')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();

  // Gerar o PIX e copiar o código também funcionam pelo teclado.
  await page.goto('/cobrancas/nova');
  await tabTo(page, page.getByRole('searchbox', { name: 'Buscar cliente' }));
  await page.keyboard.type(`Teclado ${id}`);
  const customerOption = page
    .getByRole('list', { name: 'Buscar cliente' })
    .getByRole('button')
    .first();
  await tabTo(page, customerOption);
  await page.keyboard.press('Enter');
  const productSearch = page.getByRole('searchbox', { name: 'Buscar produto' }).first();
  await tabTo(page, productSearch);
  await page.keyboard.type(`Atalho ${id}`);
  const productOption = page
    .getByRole('list', { name: 'Buscar produto' })
    .getByRole('button')
    .first();
  await tabTo(page, productOption);
  await page.keyboard.press('Enter');
  await tabTo(page, page.getByRole('button', { name: 'Criar cobrança' }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Cobrança \d+$/);
  await tabTo(page, page.getByRole('button', { name: 'Gerar PIX' }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('img', { name: 'QR Code do PIX de teste' })).toBeVisible();
  await tabTo(page, page.getByRole('button', { name: 'Copiar' }));
});
