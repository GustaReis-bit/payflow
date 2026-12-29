# Guia dos testes

Três suítes, do mais rápido para o mais completo. Todas rodam no CI a cada PR.

| Suíte           | Comando                 | O que usa                     | O que cobre                                                        |
| --------------- | ----------------------- | ----------------------------- | ------------------------------------------------------------------ |
| Unidade         | `pnpm test`             | Só Node                       | Hash de senha, assinatura do webhook, CSV, datas e regras puras    |
| Integração      | `pnpm test:integration` | Postgres e Redis reais        | Cada rota da API com o banco de verdade e um Mercado Pago simulado |
| Interface (e2e) | `pnpm test:e2e`         | Navegador, API e worker reais | Os fluxos que a pessoa faz na tela, no desktop e no celular        |

`pnpm test:coverage` roda a integração com relatório de cobertura (em `apps/api/coverage`) e falha abaixo do mínimo: 95% das linhas no geral e em `auth` e `webhooks`, 90% em `payments`, e pelo menos 70% a 75% dos desvios (`if`, `??`).

## O que cada parte garante

**Permissões** (`test/access.spec.ts`). Lista todas as rotas registradas na API e quem pode chamar cada uma. Uma rota nova que não estiver na lista faz o teste falhar, então ninguém esquece de decidir quem a acessa. Para cada rota protegida, confere que sem login dá 401 e que cada papel recebe 403 só onde deve.

**Cabeçalhos, CORS e logs** (`test/security.spec.ts`). Confere os cabeçalhos do helmet, que o CORS só libera a origem da interface e que, depois de cadastro, login errado, cliente com documento, PIX recusado e webhook falso, nenhum log contém senha, token, refresh token, documento ou segredos do gateway.

**Concorrência.** Pedidos simultâneos não duplicam efeitos:

- cadastros com o mesmo e-mail, renovações com o mesmo refresh token e dois administrators se rebaixando ao mesmo tempo (`auth.spec.ts`);
- 20 cobranças criadas juntas recebem números diferentes, e cancelamentos simultâneos registram um só (`billing.spec.ts`);
- gerar PIX várias vezes, ou gerar e cancelar juntos, nunca deixa dois PIX nem PIX aberto em cobrança cancelada (`pix.spec.ts`);
- avisos repetidos, atrasados ou fora de ordem, e aviso, atualização da tela e cancelamento juntos, terminam num estado coerente com um único registro de pagamento (`webhooks.spec.ts`).

**Acessibilidade** (`e2e/a11y.spec.ts`). Roda o [axe](https://github.com/dequelabs/axe-core) com as regras do WCAG 2.2 AA em 12 telas e estados (login com erros, status, Início, cobranças, detalhe com PIX, nova cobrança, clientes, produtos, usuários, webhooks e o diálogo de novo cliente), no desktop e no celular.

**Teclado** (`e2e/keyboard.spec.ts`). Faz login, filtra, abre e fecha um diálogo com Esc, cria uma cobrança e gera o PIX só com Tab, Enter e espaço. Confere que o foco entra no diálogo e volta ao botão que o abriu.

**Busca de segredos.** O CI roda o [gitleaks](https://github.com/gitleaks/gitleaks) em todo o histórico do git e o `pnpm audit --prod`, e falha se achar algo.

## Testes instáveis

Na máquina de desenvolvimento, com navegador e editor abertos, 4 processos do Playwright ao mesmo tempo deixavam a API sem responder dentro dos 5 s de espera. Por isso o `playwright.config.ts` usa 2 workers fora do CI. Todos os navegadores dos testes vêm do mesmo endereço, então o servidor dos testes de interface sobe com `AUTH_RATE_LIMIT=1000`; o limite padrão, de 10 por minuto, é testado na integração. Se um teste falhar só às vezes, rode com `--trace retain-on-failure` e abra o trace com `pnpm --filter @payflow/web exec playwright show-trace`.

## Revisão de segurança (Fase 7)

Revisei o código das Fases 2 a 6 (autenticação, papéis, clientes, cobranças, PIX, webhooks e dashboard). Não encontrei falha que exigisse mudança de comportamento. Pontos conferidos: JWT com algoritmo fixo e 15 minutos de validade, papel lido do banco a cada pedido, refresh token só em cookie httpOnly e com reuso detectado, token de acesso só na memória do navegador, consultas SQL sempre parametrizadas, nenhum HTML montado a partir de dados, assinatura do webhook comparada em tempo constante e segredos fora dos logs.

Ficam registrados, para quem publicar a demo:

- **Limite de tentativas** só existe no cadastro e no login. O refresh usa tokens aleatórios de 256 bits e o webhook exige assinatura, então o risco é baixo, mas um proxy na frente deveria limitar o volume.
- **Proxy reverso:** atrás de um proxy, configure o `trust proxy` do Express, senão o limite de tentativas conta todos os pedidos como vindos do mesmo endereço.
- **Assinaturas antigas do webhook** não são recusadas pela data. Repetir um aviso velho não causa efeito, porque o estado vem sempre do gateway.
- **Swagger** (`/docs`) fica público, de propósito, por ser um projeto de portfólio.

## Fora do escopo

- Teste de carga com ferramenta externa (k6, por exemplo).
- Auditoria com leitor de tela de verdade (NVDA ou Orca). O axe e o teste de teclado pegam boa parte dos problemas, mas não substituem essa verificação.
