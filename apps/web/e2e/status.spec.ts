import { expect, test, type Page } from '@playwright/test';

const up = { status: 'up', latencyMs: 3.2 };
const down = { status: 'down' };

/** Simula a API: estes testes verificam a interface, inclusive em quedas. */
async function mockHealth(page: Page, details: { postgres: object; redis: object }, status = 200) {
  await page.unroute('**/health/ready');
  await page.route('**/health/ready', (route) =>
    route.fulfill({
      status,
      json: { details },
      headers: { 'Access-Control-Allow-Origin': '*' },
    }),
  );
}

test('mostra os serviços no ar e o aviso de ambiente de testes', async ({ page }) => {
  await mockHealth(page, { postgres: up, redis: up });
  await page.goto('/status');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tudo no ar');
  await expect(page.getByTestId('postgres')).toContainText('3,2 ms');
  await expect(page.getByText('nenhum pagamento real')).toBeInViewport();
});

test('reage quando um serviço cai e quando ele volta', async ({ page }) => {
  await mockHealth(page, { postgres: up, redis: up });
  await page.goto('/status');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tudo no ar');

  await mockHealth(page, { postgres: up, redis: down }, 503);
  await page.getByRole('button', { name: 'Verificar agora' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Redis fora do ar');
  await expect(page.getByTestId('redis')).toContainText('Fora do ar');
  await expect(page.getByTestId('postgres')).toContainText('No ar');

  await mockHealth(page, { postgres: up, redis: up });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tudo no ar', {
    timeout: 8000,
  });
});

test('não inventa o estado do banco quando a API não responde', async ({ page }) => {
  await page.route('**/health/ready', (route) => route.abort());
  await page.goto('/status');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('A API não respondeu');
  await expect(page.getByTestId('api')).toContainText('Fora do ar');
  await expect(page.getByTestId('postgres')).toContainText('Sem leitura');
});

test('cabe em uma tela de 320 px sem rolagem horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await mockHealth(page, { postgres: up, redis: up });
  await page.goto('/status');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tudo no ar');

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});
