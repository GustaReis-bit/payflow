# Visão geral da arquitetura

O PayFlow é um monólito modular com uma única organização demonstrativa. O mesmo código roda em dois processos: a API (`main.ts`) e o worker da fila (`worker.ts`).

```mermaid
flowchart LR
  web[Interface React] -->|HTTP e JSON| api[API NestJS]
  api -->|Prisma| pg[(PostgreSQL)]
  api -->|ioredis e BullMQ| redis[(Redis)]
  api -->|HTTPS| mp[Mercado Pago sandbox]
  mp -->|webhook assinado| api
  worker[Worker] -->|BullMQ| redis
  worker -->|Prisma| pg
  worker -->|HTTPS| mp
```

## Módulos da API

| Módulo      | Responsabilidade                                                      |
| ----------- | --------------------------------------------------------------------- |
| `config`    | Valida as variáveis de ambiente na subida e falha cedo se faltar algo |
| `database`  | Cliente Prisma compartilhado                                          |
| `redis`     | Conexão com o Redis                                                   |
| `health`    | `/health/live` e `/health/ready`                                      |
| `auth`      | Login, sessões e o guard que protege todas as rotas                   |
| `users`     | Cadastro, papéis e situação das contas                                |
| `customers` | Clientes, com o documento criptografado                               |
| `products`  | Produtos e preços                                                     |
| `invoices`  | Cobranças, total, situação e cancelamento                             |
| `payments`  | PIX: criação, consulta e cancelamento no gateway                      |
| `dashboard` | Indicadores agregados no Postgres para o painel do Início             |
| `webhooks`  | Recebe os avisos do Mercado Pago, a fila e o worker que os processa   |
| `demo`      | Mercado Pago simulado e botão de simular pagamento (só no modo demo)  |

A função `recordAudit`, em `audit/`, grava cada mudança em `audit_logs` na mesma transação.

## Health checks

- `/health/live` só confirma que o processo responde.
- `/health/ready` consulta Postgres e Redis, com limite de 2,5 segundos para cada um, e responde 503 se algum falhar.
- A API sobe mesmo com uma dependência fora do ar e se recupera sozinha quando ela volta.
- As rotas são públicas. O motivo de uma falha vai para o log e nunca para a resposta.

## Dados

| Tabela           | Conteúdo                                              |
| ---------------- | ----------------------------------------------------- |
| `users`          | Conta, papel, situação e hash da senha                |
| `refresh_tokens` | Hash de cada refresh token, agrupado por sessão       |
| `customers`      | Contato e documento criptografado                     |
| `products`       | Nome, descrição, preço e situação                     |
| `invoices`       | Cliente, total, vencimento e situação                 |
| `invoice_items`  | Nome, preço e quantidade no momento da cobrança       |
| `payments`       | Cada PIX gerado, com o código e a situação no gateway |
| `webhook_events` | Cada aviso assinado recebido e o resultado no worker  |
| `audit_logs`     | Quem fez o quê e quando, sem dados pessoais           |

Os valores ficam em centavos, em colunas `BIGINT`. O banco recusa preço, quantidade ou total que não seja maior que zero.

## Situação da cobrança

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> canceled: cancelamento
  pending --> paid: gateway confirma
```

"Vencida" (`overdue`) não fica no banco. A API a calcula quando a cobrança está pendente e o vencimento já passou no horário de São Paulo.

## Fluxo do PIX

```mermaid
sequenceDiagram
  participant W as Interface
  participant A as API
  participant M as Mercado Pago (sandbox)
  W->>A: Gerar PIX
  A->>A: Grava o pagamento
  A->>M: Cria a order com o id do pagamento
  M-->>A: Código do PIX
  A-->>W: QR Code
  loop a cada 4 segundos, com a tela aberta
    W->>A: Atualizar situação
    A->>M: Consulta a order
    M-->>A: Situação, valor e referência
  end
  A->>A: Confere tudo e marca como paga
```

## Fluxo do webhook

```mermaid
sequenceDiagram
  participant M as Mercado Pago (sandbox)
  participant A as API
  participant R as Redis (BullMQ)
  participant K as Worker
  M->>A: POST /webhooks/mercado-pago
  A->>A: Confere x-signature
  A->>A: Grava em webhook_events (uma vez por x-request-id)
  A->>R: Enfileira o id do evento
  A-->>M: 200
  R->>K: Entrega o job
  K->>M: Consulta a order
  M-->>K: Situação, valor e referência
  K->>K: Confere e atualiza o PIX e a cobrança
```

Se o Redis estiver fora, o evento continua no banco e a reconciliação o devolve à fila. Se o worker estiver parado, o job espera no Redis.

## Limitações atuais

- Uma cobrança criada não pode ser editada: cancele e crie outra.
- Sem a chave dos webhooks, o pagamento é confirmado com a cobrança aberta na tela ou pela reconciliação, que roda a cada 5 minutos.
- A integração não foi validada no sandbox real do Mercado Pago, só com o gateway simulado ([decisão 0007](../decisions/0007-modo-demonstracao.md)). Os webhooks também nunca vieram do Mercado Pago real.
- Não há estorno nem pagamento com cartão.
- A busca por nome ou e-mail lê a tabela inteira, o que serve para o volume de uma demonstração.
- O limite de tentativas fica na memória da API. Ele vale para uma instância e zera quando ela reinicia.
- A lista de usuários mostra os 200 mais recentes, sem paginação.
- O Redis do Docker Compose não tem senha e só aceita conexões da própria máquina. Essa configuração serve apenas para desenvolvimento.
