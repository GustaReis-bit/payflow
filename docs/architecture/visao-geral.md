# Visão geral da arquitetura

O PayFlow é um monólito modular com uma única organização demonstrativa.

```mermaid
flowchart LR
  web[Interface React] -->|HTTP e JSON| api[API NestJS]
  api -->|Prisma| pg[(PostgreSQL)]
  api -->|ioredis| redis[(Redis)]
```

## Módulos da API

| Módulo     | Responsabilidade                                                      |
| ---------- | --------------------------------------------------------------------- |
| `config`   | Valida as variáveis de ambiente na subida e falha cedo se faltar algo |
| `database` | Cliente Prisma compartilhado                                          |
| `redis`    | Conexão com o Redis                                                   |
| `health`   | `/health/live` e `/health/ready`                                      |

## Health checks

- `/health/live` só confirma que o processo responde.
- `/health/ready` consulta Postgres e Redis, com limite de 2,5 segundos para cada um, e responde 503 se algum falhar.
- A API sobe mesmo com uma dependência fora do ar e se recupera sozinha quando ela volta.
- As rotas são públicas. O motivo de uma falha vai para o log e nunca para a resposta.

## Limitações atuais

- Ainda não há tabelas, autenticação nem rate limiting. Eles entram a partir da Fase 2.
- O Redis do Docker Compose não tem senha e só aceita conexões da própria máquina. Essa configuração serve apenas para desenvolvimento.
