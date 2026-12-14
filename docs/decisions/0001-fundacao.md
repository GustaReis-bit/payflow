# 0001: Fundação do projeto

Data: 14/12/2026. Situação: aceita.

## TypeScript 6 e Prisma 7, não as versões mais novas

O TypeScript 7 ainda não é aceito pelo `ts-jest` nem pelo `typescript-eslint`. O Prisma 8 ainda é release candidate. Vamos atualizar quando as ferramentas do projeto derem suporte.

## ESM na API

O NestJS 12 é distribuído como ESM, e a API segue o mesmo formato. O custo é rodar o Jest com `--experimental-vm-modules`, uma opção ainda experimental do Node.

## Só o que já tem uso

`apps/worker`, `packages/shared` e BullMQ fazem parte do escopo, mas entram junto com a primeira funcionalidade que precisar deles. A primeira migration vem com a tabela `users`, na Fase 2.

## Variáveis de ambiente em um único `.env`

O `.env` fica na raiz e atende ao Docker Compose, à API e ao Vite. O Vite só expõe ao navegador o que começa com `VITE_`. Não defina `NODE_ENV` nesse arquivo, porque o Vite o leria e geraria o bundle de desenvolvimento.

## Testes de interface com a API simulada

O Playwright simula as respostas do health check, então os testes rodam sem Docker e conseguem reproduzir quedas. A conexão real com Postgres e Redis é coberta pelos testes de integração da API.

## Dependências recém-publicadas

O pnpm 12 evita versões publicadas há menos de um dia, uma proteção contra pacotes comprometidos. Não versionamos exceções em `minimumReleaseAgeExclude`: preferimos a versão anterior até a nova completar o prazo.
