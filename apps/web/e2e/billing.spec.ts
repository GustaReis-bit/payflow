import { expect, test, type Page } from '@playwright/test';
import { signatureFor } from '../../api/src/webhooks/signature';

// Usa a API e o banco de testes reais (ver apps/api/test/e2e-server.js).
const API = 'http://localhost:3100';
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

  await page.getByRole('button', { name: 'Gerar PIX' }).click();
  await expect(page.getByRole('img', { name: 'QR Code do PIX de teste' })).toBeVisible();
  await expect(page.getByRole('timer')).toHaveText(/^(60:00|59:\d\d)$/);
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

  await expect(page.getByRole('img', { name: 'QR Code do PIX de teste' })).toHaveCount(0);

  const title = await heading(page).innerText();
  await page.getByRole('link', { name: 'Cobranças' }).click();
  await page.getByRole('button', { name: 'Canceladas' }).click();
  await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Pendentes' }).click();
  await expect(page.getByRole('link', { name: title, exact: true })).toHaveCount(0);
});

test('a tela confirma o pagamento sozinha quando o PIX é pago', async ({ page }) => {
  const id = Date.now();
  // Divide os cookies com a página, que já abre com a sessão iniciada.
  const { request } = page;
  const login = await request.post(`${API}/auth/login`, {
    data: { email: 'admin@example.com', password },
  });
  const headers = { Authorization: `Bearer ${(await login.json()).accessToken}` };
  const create = async (path: string, data: object) =>
    (await request.post(`${API}${path}`, { headers, data })).json();
  const customer = await create('/customers', {
    name: `Oficina ${id}`,
    email: `oficina-${id}@example.com`,
    document: '529.982.247-25',
  });
  const product = await create('/products', { name: `Revisão ${id}`, priceCents: 5000 });
  const invoice = await create('/invoices', {
    customerId: customer.id,
    dueAt: '2100-01-01',
    items: [{ productId: product.id, quantity: 1 }],
  });

  await page.goto(`/cobrancas/${invoice.id}`);
  await page.getByRole('button', { name: 'Gerar PIX' }).click();
  const code = await page.getByLabel('Código PIX copia e cola').inputValue();

  const orderId = code.replace('PIX-DE-TESTE-', '');
  await request.post(`http://127.0.0.1:3101/__pay/${orderId}`);
  // O aviso que o Mercado Pago mandaria, assinado com a chave do servidor de testes.
  const requestId = `e2e-${id}`;
  const signature = signatureFor(
    { dataId: orderId, requestId, ts: String(id) },
    'segredo-de-webhook-de-teste',
  );
  const notified = await request.post(`${API}/webhooks/mercado-pago?data.id=${orderId}`, {
    headers: { 'x-signature': signature, 'x-request-id': requestId },
    data: { type: 'order', action: 'order.processed', data: { id: orderId } },
  });
  expect(notified.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Pagamento confirmado', level: 2 })).toBeVisible({
    timeout: 10_000,
  });
  await expect(page.getByText('Paga', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancelar cobrança' })).toHaveCount(0);
  await noSidewaysScroll(page);

  await page.getByRole('link', { name: 'Webhooks' }).click();
  await expect(heading(page)).toHaveText('Webhooks');
  const event = page.getByRole('listitem').filter({ hasText: orderId });
  await expect(event).toContainText('Processado', { timeout: 10_000 });
  await noSidewaysScroll(page);

  // O painel do Início já conta o pagamento; a cliente aparece no ranking do período.
  await page.getByRole('link', { name: 'Início' }).click();
  await expect(page.getByRole('heading', { name: 'Painel' })).toBeVisible();
  await page.getByText('Filtrar por cliente').click();
  await page.getByRole('searchbox', { name: 'Buscar cliente' }).fill(`Oficina ${id}`);
  await page.getByRole('button', { name: new RegExp(`Oficina ${id}`) }).click();
  await expect(page.getByText('Cliente:')).toContainText(`Oficina ${id}`);
  await expect(page.getByRole('listitem').filter({ hasText: `Oficina ${id}` })).toContainText(
    '50,00',
  );
  const received = page.getByRole('definition').filter({ hasText: 'R$' }).first();
  await expect(received).toContainText('50,00');
  await noSidewaysScroll(page);

  await page.getByRole('link', { name: 'Cobranças' }).click();
  await page.getByRole('button', { name: 'Pagas' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar CSV' }).click();
  const csv = await (await download).createReadStream();
  let text = '';
  for await (const chunk of csv) text += String(chunk);
  expect(text).toContain(`Oficina ${id};Paga;50,00`);
});

test('na demonstração, o botão Simular pagamento confirma o PIX pelo webhook', async ({ page }) => {
  const id = Date.now();
  const { request } = page;
  const login = await request.post(`${API}/auth/login`, {
    data: { email: 'admin@example.com', password },
  });
  const headers = { Authorization: `Bearer ${(await login.json()).accessToken}` };
  const create = async (path: string, data: object) =>
    (await request.post(`${API}${path}`, { headers, data })).json();
  const customer = await create('/customers', {
    name: `Livraria ${id}`,
    email: `livraria-${id}@example.com`,
    document: '529.982.247-25',
  });
  const product = await create('/products', { name: `Livro ${id}`, priceCents: 4590 });
  const invoice = await create('/invoices', {
    customerId: customer.id,
    dueAt: '2100-01-01',
    items: [{ productId: product.id, quantity: 1 }],
  });

  await page.goto(`/cobrancas/${invoice.id}`);
  await expect(page.getByText('Mercado Pago simulado')).toBeVisible();
  await page.getByRole('button', { name: 'Gerar PIX' }).click();
  await page.getByRole('button', { name: 'Simular pagamento' }).click();
  await expect(page.getByRole('heading', { name: 'Pagamento confirmado', level: 2 })).toBeVisible({
    timeout: 10_000,
  });
  await page.getByRole('link', { name: 'Webhooks' }).click();
  const orderEvent = page.getByRole('listitem').filter({ hasText: 'Processado' });
  await expect(orderEvent.first()).toBeVisible();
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
