# PayFlow

Projeto de portfólio: gestão de clientes, cobranças e pagamentos com gateway externo.

> **Ambiente de testes (sandbox).** O projeto usa dados fictícios e não processa pagamentos reais. Ele não é um produto comercial nem está pronto para operação financeira.

![Página de status mostrando a API, o Postgres e o Redis no ar](docs/images/status.png)

## O que já funciona

- **Contas e sessões:** cadastro, login, renovação automática e saída em todas as abas.
- **Papéis:** administrator, operator e viewer. O administrator muda o papel ou desativa uma conta, e a mudança vale na hora.
- **API documentada:** Swagger, validação de entrada, CORS restrito e limite de tentativas no login.
- **Status ao vivo:** página animada que mostra se a API, o Postgres e o Redis respondem.

![Tela de login](docs/images/entrar.png)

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
- Preencha `ADMIN_NAME`, `ADMIN_EMAIL` e `ADMIN_PASSWORD` com os dados do primeiro administrator.

Depois suba o banco, crie as tabelas e o administrator, e inicie o projeto:

```bash
docker compose up -d --wait
pnpm db:migrate
pnpm admin:create
pnpm dev
```

Se o Node foi instalado pelo `apt`, use `sudo corepack enable pnpm`.

| Endereço                           | O que é                                          |
| ---------------------------------- | ------------------------------------------------ |
| http://localhost:5173              | Interface                                        |
| http://localhost:3000/docs         | Swagger                                          |
| http://localhost:3000/health/live  | A API está respondendo                           |
| http://localhost:3000/health/ready | Postgres e Redis respondem (503 se algum falhar) |

O Postgres usa a porta 5433 e o Redis a 6380, para não conflitar com instalações locais. Para ver a página reagir a uma queda, rode `docker compose stop redis`, abra http://localhost:5173/status e depois rode `docker compose start redis`.

## Comandos

| Comando                 | O que faz                                           |
| ----------------------- | --------------------------------------------------- |
| `pnpm dev`              | Sobe a API e a interface com recarga automática     |
| `pnpm db:migrate`       | Aplica as migrations pendentes                      |
| `pnpm admin:create`     | Cria o administrator definido no `.env`             |
| `pnpm lint`             | Verifica o código com ESLint                        |
| `pnpm format`           | Formata com Prettier                                |
| `pnpm typecheck`        | Verifica os tipos                                   |
| `pnpm test`             | Testes da API, sem Docker                           |
| `pnpm test:integration` | Testes com Postgres e Redis reais (exige o Docker)  |
| `pnpm test:e2e`         | Testes no navegador com a API real (exige o Docker) |
| `pnpm build`            | Gera a versão de produção                           |

Os testes com Docker usam um banco separado, o `payflow_test`, e não tocam nos seus dados.

Na primeira vez, instale o navegador dos testes com `pnpm --filter @payflow/web exec playwright install chromium`.

## Estrutura

```
apps/api    API NestJS e schema do Prisma
apps/web    Interface React
docs        Arquitetura e decisões técnicas
```

Veja a [arquitetura](docs/architecture/visao-geral.md), a [segurança da autenticação](docs/security/autenticacao.md) e as decisões da [fundação](docs/decisions/0001-fundacao.md) e da [autenticação](docs/decisions/0002-autenticacao.md).

## Roadmap

1. Fundação (concluída)
2. **Autenticação e papéis** (esta fase)
3. Clientes, produtos e cobranças
4. Gateway de pagamento em sandbox (PIX primeiro)
5. Webhooks com fila
6. Dashboard
7. Qualidade, segurança e acessibilidade
8. Publicação do portfólio
