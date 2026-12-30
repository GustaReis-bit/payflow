# PayFlow

[![CI](https://github.com/GustaReis-bit/payflow/actions/workflows/ci.yml/badge.svg)](https://github.com/GustaReis-bit/payflow/actions/workflows/ci.yml)

Gestão de clientes, cobranças e pagamentos PIX com gateway externo, webhooks assinados e fila. Projeto de portfólio feito em 8 fases, cada uma com o seu PR, testes e decisões documentadas.

> **Demonstração com dados fictícios.** O PayFlow não processa pagamentos reais, não é um produto comercial e não está pronto para operação financeira. O PIX roda contra um **Mercado Pago simulado**; a integração com o sandbox real nunca foi validada ([por quê](docs/decisions/0007-modo-demonstracao.md)).

![Painel do Início com recebido, emitido, em aberto e vencido, gráfico por dia e clientes que mais pagaram](docs/images/dashboard.png)

## Em 1 minuto

- **Stack:** NestJS e React com TypeScript, PostgreSQL com Prisma, Redis com BullMQ, Docker Compose e GitHub Actions.
- **Dinheiro em centavos** (`BIGINT`), nunca em ponto flutuante, e somado no banco.
- **Pagamento só muda pelo gateway:** a tela e o webhook apenas avisam; a API sempre consulta o Mercado Pago antes de dar baixa numa cobrança.
- **Webhooks à prova de repetição:** assinatura HMAC conferida em tempo constante, evento gravado antes de processar, worker separado, idempotência e reconciliação a cada 5 minutos.
- **Segurança:** Argon2id, JWT de 15 minutos com refresh token rotativo e revogável, papéis conferidos no banco a cada pedido, documento dos clientes cifrado com AES-256-GCM e logs sem segredos.
- **Qualidade:** 38 testes de unidade, 110 de integração com Postgres e Redis reais (cobertura de 98% das linhas) e 26 testes de navegador no desktop e no celular, incluindo acessibilidade WCAG 2.2 AA e uso só com teclado.

## Arquitetura

```mermaid
flowchart LR
  web[Interface React] -->|HTTP e JSON| api[API NestJS]
  api -->|Prisma| pg[(PostgreSQL)]
  api -->|BullMQ| redis[(Redis)]
  worker[Worker] -->|BullMQ| redis
  worker -->|Prisma| pg
  api -->|Orders API| mp[Mercado Pago<br/>simulado ou sandbox]
  worker -->|consulta a order| mp
  mp -->|webhook assinado| api
```

Mais detalhes na [visão geral da arquitetura](docs/architecture/visao-geral.md).

## O que funciona

- **Contas e sessões:** cadastro, login, renovação automática e saída em todas as abas.
- **Papéis:** administrator, operator e viewer. O administrator muda o papel ou desativa uma conta, e a mudança vale na hora.
- **Clientes:** cadastro com CPF ou CNPJ criptografado, busca e arquivamento.
- **Produtos:** preço em reais, com opção de desativar.
- **Cobranças:** total calculado pela API, filtro por situação e histórico de cada ação.
- **PIX:** QR Code, código copia e cola, validade de 60 minutos e confirmação automática na tela.
- **Webhooks com fila:** o aviso tem a assinatura conferida, é guardado e processado por um worker separado, sem duplicar efeitos.
- **Dashboard:** recebido, emitido, em aberto e vencido, gráfico por dia, conversão do PIX e clientes que mais pagaram, com filtros por período e cliente.
- **Exportação CSV:** as cobranças filtradas, no formato do Excel em português e sem dados de contato.
- **Painel de webhooks:** o administrator acompanha cada aviso, as tentativas e as falhas.
- **API documentada:** Swagger, validação de entrada, CORS restrito e limite de tentativas no login.
- **Status ao vivo:** página animada que mostra se a API, o Postgres e o Redis respondem.

![Cobrança com o QR Code do PIX, o botão Simular pagamento e o histórico em linha do tempo](docs/images/pix.png)

![Painel de webhooks com avisos processados, ignorados e com falha](docs/images/webhooks.png)

<details>
<summary>Mais telas</summary>

![Cobrança vencida, com os itens e o histórico](docs/images/cobranca.png)

![Tela de login](docs/images/entrar.png)

![Página de status mostrando a API, o Postgres e o Redis no ar](docs/images/status.png)

</details>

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

O `MERCADO_PAGO_ACCESS_TOKEN` e a `MERCADO_PAGO_WEBHOOK_SECRET` ficam vazios: a demonstração não precisa deles. Veja [como usar o sandbox real](#sandbox-real-do-mercado-pago-opcional).

> **Guarde uma cópia da `DOCUMENT_ENCRYPTION_KEY`.** Ela cifra os documentos dos clientes. Se você perder ou trocar a chave, os documentos já salvos não podem ser recuperados.

Depois suba o banco, crie as tabelas e o administrator, e inicie o projeto:

```bash
docker compose up -d --wait
pnpm db:migrate
pnpm admin:create
pnpm dev:demo
```

`pnpm dev:demo` sobe tudo com o **Mercado Pago simulado**: gere um PIX numa cobrança e clique em **Simular pagamento**. O `pnpm dev` faz o mesmo sem o simulado, para usar uma credencial de teste do Mercado Pago.

Já tinha o projeto de uma fase anterior? Compare o seu `.env` com o `.env.example`, preencha o que faltar e rode `pnpm install` e `pnpm db:migrate`.

Se o Node foi instalado pelo `apt`, use `sudo corepack enable pnpm`.

| Endereço                           | O que é                                          |
| ---------------------------------- | ------------------------------------------------ |
| http://localhost:5173              | Interface                                        |
| http://localhost:3000/docs         | Swagger                                          |
| http://localhost:3000/health/live  | A API está respondendo                           |
| http://localhost:3000/health/ready | Postgres e Redis respondem (503 se algum falhar) |

O Postgres usa a porta 5433 e o Redis a 6380, para não conflitar com instalações locais. Para ver a página reagir a uma queda, rode `docker compose stop redis`, abra http://localhost:5173/status e depois rode `docker compose start redis`.

## Sandbox real do Mercado Pago (opcional)

> **Não validado.** O projeto foi concluído sem conta no Mercado Pago, então estes passos seguem a documentação oficial, mas nunca foram executados. Veja a [decisão 0007](docs/decisions/0007-modo-demonstracao.md).

1. Entre em [Suas integrações](https://www.mercadopago.com.br/developers/panel/app) e crie uma aplicação de Checkout Transparente.
2. Com o seletor de ambiente em **Teste**, abra **Credenciais** e copie o Access Token para `MERCADO_PAGO_ACCESS_TOKEN`, no `.env`.
3. Rode `pnpm dev`, abra uma cobrança pendente e clique em **Gerar PIX**. O pagador fictício `APRO` faz o sandbox aprovar o PIX sozinho.

### Webhooks (opcional)

Sem webhook, o PIX é confirmado enquanto a cobrança está aberta na tela e pela reconciliação a cada 5 minutos. Para receber os avisos na hora:

1. Exponha a API local com um túnel HTTPS, como o [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) (`cloudflared tunnel --url http://localhost:3000`).
2. Na aplicação do Mercado Pago, abra **Webhooks > Configurar notificações** e use `https://<seu-túnel>/webhooks/mercado-pago` em **URL modo teste**, com o evento **Order (Mercado Pago)**.
3. Clique em **Salvar**, copie a **assinatura secreta** para `MERCADO_PAGO_WEBHOOK_SECRET`, no `.env`, e reinicie o `pnpm dev`.
4. Gere um PIX e acompanhe o aviso em http://localhost:5173/webhooks.

> **Nunca use o token de produção.** Ele tem o mesmo prefixo (`APP_USR`) do token de teste. A API cancela e bloqueia o PIX quando a resposta não traz um link de sandbox, mas essa checagem é uma segunda barreira.

## Comandos

| Comando                 | O que faz                                           |
| ----------------------- | --------------------------------------------------- |
| `pnpm dev:demo`         | Sobe tudo com o Mercado Pago simulado               |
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
apps/api    API NestJS, worker da fila, Mercado Pago simulado e schema do Prisma
apps/web    Interface React
docs        Arquitetura, segurança, qualidade e decisões técnicas
```

## Documentação

- [Arquitetura](docs/architecture/visao-geral.md)
- Segurança: [autenticação](docs/security/autenticacao.md) e [dados de clientes](docs/security/dados-de-clientes.md)
- [Guia dos testes e revisão de segurança](docs/quality/testes.md)
- [Roteiro do vídeo de demonstração](docs/roteiro-do-video.md)
- Decisões: [fundação](docs/decisions/0001-fundacao.md), [autenticação](docs/decisions/0002-autenticacao.md), [cobranças](docs/decisions/0003-cobrancas.md), [PIX](docs/decisions/0004-pix-em-sandbox.md), [webhooks](docs/decisions/0005-webhooks-com-fila.md), [dashboard](docs/decisions/0006-dashboard.md) e [modo demonstração](docs/decisions/0007-modo-demonstracao.md)

## Limitações

- **Sem validação no sandbox real do Mercado Pago.** O adaptador segue a documentação oficial e é testado contra um simulado no mesmo formato, mas nunca rodou com uma credencial de teste.
- Sem deploy público: a demonstração roda na sua máquina.
- Sem estorno, cartão, edição de cobrança ou multiempresa.
- O limite de tentativas fica na memória de uma instância da API.
- Não há teste de carga nem auditoria com leitor de tela de verdade.

A lista completa está na [arquitetura](docs/architecture/visao-geral.md#limitações-atuais) e no [guia dos testes](docs/quality/testes.md).

## Roadmap

Todas as fases foram concluídas:

1. Fundação
2. Autenticação e papéis
3. Clientes, produtos e cobranças
4. Gateway de pagamento, com PIX
5. Webhooks com fila
6. Dashboard
7. Qualidade, segurança e acessibilidade
8. Publicação do portfólio

Próximos passos possíveis: validar no sandbox real, publicar uma demo on-line e adicionar estorno.
