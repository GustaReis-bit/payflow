# 0002: Autenticação

Data: 14/12/2026. Situação: aceita.

## Argon2id nativo do Node

O Node 24 traz Argon2 no módulo `crypto`, então não usamos biblioteca com código nativo. O hash segue o formato PHC, que guarda os parâmetros e permite aumentá-los depois sem invalidar as senhas.

## Tabela `refresh_tokens`

Ela não aparece no escopo original. É necessária para encerrar sessões e detectar o reuso de um token, o que um JWT sozinho não permite.

## Papel lido do banco, não do token

Cada requisição faz uma consulta a mais, pela chave primária. Em troca, desativar uma conta ou mudar um papel tem efeito imediato.

## Zod em vez de class-validator

O NestJS 12 aceita schemas Zod nas rotas e os publica no Swagger. O Zod já validava as variáveis de ambiente, então um só schema cobre a validação, os tipos e a documentação.

## Uma aba renova por vez

Todas as abas dividem o mesmo cookie, e duas renovações juntas pareceriam reuso de token. A interface usa a Web Locks API para que uma espere a outra.

## Testes de navegador com a API real

A partir desta fase, o Playwright sobe a API no banco `payflow_test`. As quedas de serviço continuam simuladas.
