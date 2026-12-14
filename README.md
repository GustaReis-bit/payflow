# PayFlow

Projeto de portfólio: gestão de clientes, cobranças e pagamentos com gateway externo.

> **Ambiente de testes (sandbox).** O projeto usa dados fictícios e não processa pagamentos reais. Ele não é um produto comercial nem está pronto para operação financeira.

![Página de status mostrando a API, o Postgres e o Redis no ar](docs/images/status.png)

## O que já funciona

A Fase 1 (Fundação) entrega a base do projeto:

- API NestJS com health checks, validação das variáveis de ambiente, CORS restrito e Swagger.
- PostgreSQL com Prisma e Redis, em Docker Compose.
- Página de status animada, que mostra ao vivo se cada serviço responde.
- Lint, format, testes e build no GitHub Actions.

## Como rodar (Ubuntu)

Você precisa do [Node.js 24](https://nodejs.org/) e do [Docker com Compose](https://docs.docker.com/engine/install/ubuntu/).

```bash
git clone https://github.com/GustaReis-bit/payflow.git
cd payflow
corepack enable pnpm
pnpm install
cp .env.example .env
docker compose up -d --wait
pnpm dev
```

Troque `troque-esta-senha` no `.env` antes de subir o Docker, nas duas linhas em que ela aparece. Se o Node foi instalado pelo `apt`, use `sudo corepack enable pnpm`.

| Endereço                           | O que é                                          |
| ---------------------------------- | ------------------------------------------------ |
| http://localhost:5173              | Interface                                        |
| http://localhost:3000/docs         | Swagger                                          |
| http://localhost:3000/health/live  | A API está respondendo                           |
| http://localhost:3000/health/ready | Postgres e Redis respondem (503 se algum falhar) |

O Postgres usa a porta 5433 e o Redis a 6380, para não conflitar com instalações locais. Para ver a página reagir a uma queda, rode `docker compose stop redis` e depois `docker compose start redis`.

## Comandos

| Comando                 | O que faz                                              |
| ----------------------- | ------------------------------------------------------ |
| `pnpm dev`              | Sobe a API e a interface com recarga automática        |
| `pnpm lint`             | Verifica o código com ESLint                           |
| `pnpm format`           | Formata com Prettier                                   |
| `pnpm typecheck`        | Verifica os tipos                                      |
| `pnpm test`             | Testes da API, sem Docker                              |
| `pnpm test:integration` | Testes com Postgres e Redis reais (exige o Docker)     |
| `pnpm test:e2e`         | Testes da interface com Playwright, com a API simulada |
| `pnpm build`            | Gera a versão de produção                              |

Na primeira vez, instale o navegador dos testes com `pnpm --filter @payflow/web exec playwright install chromium`.

## Estrutura

```
apps/api    API NestJS e schema do Prisma
apps/web    Interface React
docs        Arquitetura e decisões técnicas
```

Veja a [arquitetura](docs/architecture/visao-geral.md) e as [decisões da fundação](docs/decisions/0001-fundacao.md).

## Roadmap

1. **Fundação** (esta fase)
2. Autenticação e papéis
3. Clientes, produtos e cobranças
4. Gateway de pagamento em sandbox (PIX primeiro)
5. Webhooks com fila
6. Dashboard
7. Qualidade, segurança e acessibilidade
8. Publicação do portfólio
