import { expect, test, type Page } from '@playwright/test';

// Usa a API e o banco de testes reais (ver apps/api/test/e2e-server.js).
const password = 'senha-de-teste';
const heading = (page: Page) => page.getByRole('heading', { level: 1 });

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

test('cadastra cliente e produto, cria a cobrança e cancela', async ({ page }) => {
  const id = Date.now();
  const customer = `Padaria ${id}`;
  const product = `Assinatura ${id}`;

  await page.goto('/clientes');
  await page.getByLabel('E-mail').fill('admin@example.com');
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(heading(page)).toHaveText('Clientes');

  // Documento inválido: o foco vai ao campo e o que foi digitado continua lá.
  await page.getByRole('button', { name: 'Novo cliente' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nome').fill(customer);
  await dialog.getByLabel('E-mail').fill(`padaria-${id}@example.com`);
  await dialog.getByLabel('CPF ou CNPJ').fill('529.982.247-26');
  await dialog.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(dialog.getByLabel('CPF ou CNPJ')).toBeFocused();
  await expect(dialog.getByLabel('Nome')).toHaveValue(customer);
  await dialog.getByLabel('CPF ou CNPJ').fill('529.982.247-25');
  await dialog.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(heading(page)).toHaveText(customer);
  await expect(page.getByText('***.***.**7-25')).toBeVisible();
  await noSidewaysScroll(page);

  await page.getByRole('link', { name: 'Produtos' }).click();
  await page.getByRole('button', { name: 'Novo produto' }).click();
  await dialog.getByLabel('Nome').fill(product);
  await dialog.getByLabel('Preço').pressSequentially('14990');
  await expect(dialog.getByLabel('Preço')).toHaveValue(/149,90/);
  await dialog.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole('link', { name: 'Clientes' }).click();
  // Clica antes de a busca disparar: ela não pode trazer a pessoa de volta para a lista.
  await page.getByLabel('Buscar por nome ou e-mail').fill(customer);
  await page.getByRole('link', { name: customer }).click();
  await expect(heading(page)).toHaveText(customer);
  await page.getByRole('link', { name: 'Nova cobrança' }).click();
  await expect(heading(page)).toHaveText('Nova cobrança');
  await expect(page.getByText(customer)).toBeVisible();

  await page.getByRole('button', { name: 'Criar cobrança' }).click();
  await expect(page.getByRole('alert')).toHaveText('Adicione pelo menos um produto');
  await page.getByLabel('Buscar produto').first().fill(product);
  await page.getByRole('button', { name: product }).click();
  await page.getByLabel(`Quantidade de ${product}`).fill('3');
  await expect(page.getByRole('complementary', { name: 'Resumo' })).toContainText('449,70');
  await noSidewaysScroll(page);
  await page.getByRole('button', { name: 'Criar cobrança' }).click();

  await expect(heading(page)).toHaveText(/^Cobrança \d+$/);
  await expect(page.getByText('Pendente', { exact: true })).toBeVisible();
  await expect(page.getByText('Aguardando pagamento')).toBeVisible();
  await noSidewaysScroll(page);

  // Esc fecha a confirmação sem cancelar nada.
  await page.getByRole('button', { name: 'Cancelar cobrança' }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancelar cobrança' }).click();
  await dialog.getByRole('button', { name: 'Cancelar cobrança' }).click();
  await expect(page.getByText('Cancelada', { exact: true })).toBeVisible();
  await expect(page.getByText('Cobrança cancelada')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancelar cobrança' })).toHaveCount(0);

  const title = await heading(page).innerText();
  await page.getByRole('link', { name: 'Cobranças' }).click();
  await page.getByRole('button', { name: 'Canceladas' }).click();
  await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Pendentes' }).click();
  await expect(page.getByRole('link', { name: title, exact: true })).toHaveCount(0);
});

test('leitor consulta, mas não vê ações de mudança', async ({ page }) => {
  await page.goto('/criar-conta');
  await page.getByLabel('Nome').fill('Lia');
  await page.getByLabel('E-mail').fill(`lia-${Date.now()}@example.com`);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(heading(page)).toHaveText('Olá, Lia');

  for (const [link, action] of [
    ['Clientes', 'Novo cliente'],
    ['Produtos', 'Novo produto'],
    ['Cobranças', 'Nova cobrança'],
  ] as const) {
    await page.getByRole('navigation').getByRole('link', { name: link }).click();
    await expect(heading(page)).toHaveText(link);
    await expect(page.getByText(action)).toHaveCount(0);
  }
  await page.goto('/cobrancas/nova');
  await expect(heading(page)).toHaveText('Olá, Lia');
});
