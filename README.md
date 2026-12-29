# PayFlow

Projeto de portfólio: gestão de clientes, cobranças e pagamentos com gateway externo.

> **Ambiente de testes (sandbox).** O projeto usa dados fictícios e não processa pagamentos reais. Ele não é um produto comercial nem está pronto para operação financeira.

![Painel do Início com recebido, emitido, em aberto e vencido, gráfico por dia e clientes que mais pagaram](docs/images/dashboard.png)

## O que já funciona

- **Contas e sessões:** cadastro, login, renovação automática e saída em todas as abas.
- **Papéis:** administrator, operator e viewer. O administrator muda o papel ou desativa uma conta, e a mudança vale na hora.
- **Clientes:** cadastro com CPF ou CNPJ criptografado, busca e arquivamento.
- **Produtos:** preço em reais, com opção de desativar.
- **Cobranças:** total calculado pela API, filtro por situação e histórico de cada ação.
- **PIX em sandbox:** QR Code, código copia e cola e confirmação automática. Até agora foi testado com um Mercado Pago simulado; falta validar no sandbox real.
- **Webhooks com fila:** o aviso do Mercado Pago tem a assinatura conferida, é guardado e processado por um worker separado, sem duplicar efeitos. A cada 5 minutos, uma reconciliação confere os PIX que seguem abertos.
- **Dashboard:** recebido, emitido, em aberto e vencido, gráfico por dia, conversão do PIX e clientes que mais pagaram, com filtro por período e cliente. Tudo calculado no banco.
- **Exportação CSV:** as cobranças filtradas, no formato do Excel em português e sem dados de contato.
- **Painel de webhooks:** o administrator acompanha cada aviso, as tentativas e as falhas.
- **API documentada:** Swagger, validação de entrada, CORS restrito e limite de tentativas no login.
- **Status ao vivo:** página animada que mostra se a API, o Postgres e o Redis respondem.

![Cobrança com o QR Code do PIX de teste e o histórico em linha do tempo](docs/images/pix.png)

![Painel de webhooks com avisos processados, ignorados e com falha](docs/images/webhooks.png)

![Cobrança vencida, com os itens e o histórico](docs/images/cobranca.png)

![Tela de login](docs/images/entrar.png)

![Página de status mostrando a API, o Postgres e o Redis no ar](docs/images/status.png)

## Como rodar (Ubuntu)

Você precisa do [Node.js 24](https://nodejs.org/) e do [Docker com Compose](https://docs.docker.com/engine/install/ubuntu/).

```bash
git clone https://github.com/GustaReis-bit/payflow.git
cd payflow
corepack enable pnpm
pnpm install
cp .env.example .env
```

Edite o `.env` antes de continuar:

- Troque `troque-esta-senha` nas duas linhas em que ela aparece.
- Preencha `JWT_SECRET` com o resultado de `openssl rand -hex 32`.
- Preencha `DOCUMENT_ENCRYPTION_KEY` com outro resultado de `openssl rand -hex 32`.
- Preencha `ADMIN_NAME`, `ADMIN_EMAIL` e `ADMIN_PASSWORD` com os dados do primeiro administrator.

O `MERCADO_PAGO_ACCESS_TOKEN` e a `MERCADO_PAGO_WEBHOOK_SECRET` são opcionais. Veja [como configurar o PIX](#pix-em-sandbox-opcional).

> **Guarde uma cópia da `DOCUMENT_ENCRYPTION_KEY`.** Ela cifra os documentos dos clientes. Se você perder ou trocar a chave, os documentos já salvos não podem ser recuperados.

Depois suba o banco, crie as tabelas e o administrator, e inicie o projeto:

```bash
docker compose up -d --wait
pnpm db:migrate
pnpm admin:create
pnpm dev
```

Já tinha o projeto de uma fase anterior? Compare o seu `.env` com o `.env.example`, preencha o que faltar e rode `pnpm install` e `pnpm db:migrate`.

Se o Node foi instalado pelo `apt`, use `sudo corepack enable pnpm`.

| Endereço                           | O que é                                          |
| ---------------------------------- | ------------------------------------------------ |
| http://localhost:5173              | Interface                                        |
| http://localhost:3000/docs         | Swagger                                          |
| http://localhost:3000/health/live  | A API está respondendo                           |
| http://localhost:3000/health/ready | Postgres e Redis respondem (503 se algum falhar) |

O Postgres usa a porta 5433 e o Redis a 6380, para não conflitar com instalações locais. Para ver a página reagir a uma queda, rode `docker compose stop redis`, abra http://localhost:5173/status e depois rode `docker compose start redis`.

## PIX em sandbox (opcional)

1. Entre em [Suas integrações](https://www.mercadopago.com.br/developers/panel/app), no Mercado Pago Developers, e crie uma aplicação com Checkout Transparente e a API Orders.
2. Copie o Access Token das credenciais **de teste** para `MERCADO_PAGO_ACCESS_TOKEN`, no `.env`.
3. Reinicie o `pnpm dev`, abra uma cobrança pendente e clique em **Gerar PIX**.

### Webhooks (opcional)

Sem webhook, o PIX é confirmado enquanto a cobrança está aberta na tela e pela reconciliação a cada 5 minutos. Para receber os avisos na hora:

1. Exponha a API local com um túnel HTTPS, como o [ngrok](https://ngrok.com/docs/getting-started/) (`ngrok http 3000`).
2. Na aplicação do Mercado Pago, abra **Webhooks > Configurar notificações**, no modo de teste, e use `https://<seu-túnel>/webhooks/mercado-pago` com o evento **Order (Mercado Pago)**.
3. Copie a **assinatura secreta** gerada pelo painel para `MERCADO_PAGO_WEBHOOK_SECRET`, no `.env`, e reinicie o `pnpm dev`.
4. Use **Simular notificação** no painel e acompanhe o resultado em http://localhost:5173/webhooks.

> **Nunca use o token de produção.** Ele tem o mesmo prefixo (`APP_USR`) do token de teste. A API cancela e bloqueia o PIX quando a resposta não traz um link de sandbox, mas essa checagem é uma segunda barreira.

## Comandos

| Comando                 | O que faz                                           |
| ----------------------- | --------------------------------------------------- |
| `pnpm dev`              | Sobe a API, o worker e a interface com recarga      |
| `pnpm db:migrate`       | Aplica as migrations e atualiza o cliente do Prisma |
| `pnpm admin:create`     | Cria o administrator definido no `.env`             |
| `pnpm lint`             | Verifica o código com ESLint                        |
| `pnpm format`           | Formata com Prettier                                |
| `pnpm typecheck`        | Verifica os tipos                                   |
| `pnpm test`             | Testes da API, sem Docker                           |
| `pnpm test:integration` | Testes com Postgres e Redis reais (exige o Docker)  |
| `pnpm test:coverage`    | Os mesmos, com relatório e mínimo de cobertura      |
| `pnpm test:e2e`         | Testes no navegador com a API real (exige o Docker) |
| `pnpm build`            | Gera a versão de produção                           |

O [guia dos testes](docs/quality/testes.md) explica o que cada suíte cobre. Os testes com Docker usam um banco separado, o `payflow_test`, e não tocam nos seus dados.

Na primeira vez, instale o navegador dos testes com `pnpm --filter @payflow/web exec playwright install chromium`.

## Estrutura

```
apps/api    API NestJS, worker da fila e schema do Prisma
apps/web    Interface React
docs        Arquitetura e decisões técnicas
```

Veja a [arquitetura](docs/architecture/visao-geral.md), a [segurança da autenticação](docs/security/autenticacao.md), a [proteção dos dados de clientes](docs/security/dados-de-clientes.md) e as decisões da [fundação](docs/decisions/0001-fundacao.md), da [autenticação](docs/decisions/0002-autenticacao.md), das [cobranças](docs/decisions/0003-cobrancas.md), do [PIX](docs/decisions/0004-pix-em-sandbox.md), dos [webhooks](docs/decisions/0005-webhooks-com-fila.md) e do [dashboard](docs/decisions/0006-dashboard.md).

## Roadmap

1. Fundação (concluída)
2. Autenticação e papéis (concluída)
3. Clientes, produtos e cobranças (concluída)
4. Gateway de pagamento em sandbox, com PIX (concluída)
5. Webhooks com fila (concluída)
6. Dashboard (concluída)
7. **Qualidade, segurança e acessibilidade** (esta fase)
8. Publicação do portfólio
