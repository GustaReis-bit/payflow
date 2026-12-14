# Visão geral da arquitetura

O PayFlow é um monólito modular com uma única organização demonstrativa.

```mermaid
flowchart LR
  web[Interface React] -->|HTTP e JSON| api[API NestJS]
  api -->|Prisma| pg[(PostgreSQL)]
  api -->|ioredis| redis[(Redis)]
  api -->|HTTPS| mp[Mercado Pago sandbox]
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

## Limitações atuais

- Uma cobrança criada não pode ser editada: cancele e crie outra.
- O pagamento só é confirmado com a cobrança aberta na tela de um operator ou administrator. Os webhooks da próxima fase resolvem isso.
- A integração ainda não foi validada no sandbox real do Mercado Pago, só com um gateway simulado.
- Não há estorno nem pagamento com cartão.
- A busca por nome ou e-mail lê a tabela inteira, o que serve para o volume de uma demonstração.
- O limite de tentativas fica na memória da API. Ele vale para uma instância e zera quando ela reinicia.
- A lista de usuários mostra os 200 mais recentes, sem paginação.
- O Redis do Docker Compose não tem senha e só aceita conexões da própria máquina. Essa configuração serve apenas para desenvolvimento.
