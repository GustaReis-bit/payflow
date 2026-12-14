# Segurança da autenticação

## Senhas

As senhas têm de 10 a 128 caracteres e são guardadas com Argon2id (19 MiB, 2 passagens), com salt próprio para cada conta.

## Sessão

| Token                 | Duração                 | Onde fica                                     |
| --------------------- | ----------------------- | --------------------------------------------- |
| Token de acesso (JWT) | 15 minutos              | Memória da página                             |
| Refresh token         | Até 7 dias após o login | Cookie `httpOnly`, `SameSite=Strict`, `/auth` |

- Cada refresh token vale uma vez. A renovação o troca por outro, sem estender o prazo de 7 dias.
- O banco guarda só o hash do refresh token.
- Se um token já usado reaparece, a API encerra aquela sessão inteira, porque ele pode ter sido copiado.
- Em produção (`NODE_ENV=production`), o cookie só trafega por HTTPS.

## Permissões

- Toda rota exige login, exceto as marcadas com `@Public()`.
- O papel e a situação da conta são lidos do banco a cada requisição, então mudanças valem na hora.
- O cadastro sempre cria a conta como viewer.
- O sistema nunca fica sem um administrator ativo, mesmo com alterações simultâneas.

## Proteção contra tentativas

Login e cadastro aceitam 10 tentativas por minuto para cada endereço IP. O login dá a mesma resposta para senha errada, e-mail inexistente e conta desativada.

## Limitações conhecidas

- O cadastro informa quando um e-mail já existe, o que permite descobrir contas. Evitar isso exige verificação por e-mail, que ainda não existe.
- Ao sair, o token de acesso já emitido continua válido por até 15 minutos. Ele só existe na memória da página, que é limpa na saída.
- Se a conexão cair exatamente durante uma renovação, a pessoa pode precisar entrar de novo.
- Não há recuperação de senha nem segundo fator.
