# Roteiro do vídeo de demonstração (cerca de 2 minutos)

Grave a tela em 1280 x 800, com o `pnpm dev:demo` rodando e alguns clientes e cobranças já criados. Fale com calma: o objetivo é mostrar o fluxo e as decisões, não cada tela.

| Tempo       | Na tela                                                            | O que falar                                                                                                                                       |
| ----------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00 a 0:15 | README no GitHub, com o selo do CI e o aviso de demonstração       | "O PayFlow é um projeto de portfólio de gestão de cobranças com PIX. Ele roda com um Mercado Pago simulado e dados fictícios."                    |
| 0:15 a 0:30 | Login como administrator e o painel do Início                      | "O painel mostra recebido, emitido, em aberto e vencido. Todos os números são somados no banco, em centavos."                                     |
| 0:30 a 0:50 | Clientes, depois Nova cobrança: escolher cliente e produto e criar | "O documento do cliente é cifrado no banco. O total da cobrança é calculado pela API, nunca pelo navegador."                                      |
| 0:50 a 1:15 | Na cobrança, Gerar PIX e depois Simular pagamento                  | "O botão faz o papel do banco. O simulado envia um webhook assinado, que vai para uma fila, e o worker consulta o gateway antes de confirmar."    |
| 1:15 a 1:30 | A tela mudando sozinha para Pagamento confirmado e o histórico     | "A tela não sabe que o pagamento aconteceu: ela pergunta à API, que só confirma depois do gateway."                                               |
| 1:30 a 1:45 | Página Webhooks, com o aviso processado                            | "Cada aviso fica registrado. Duplicados, atrasados ou fora de ordem não repetem o efeito."                                                        |
| 1:45 a 2:00 | Swagger em `/docs` e a aba Actions do GitHub com o CI verde        | "A API está documentada, e o CI roda lint, testes com Postgres e Redis reais, testes de navegador, acessibilidade e busca de segredos a cada PR." |

Dicas:

- Antes de gravar, feche abas com dados pessoais e use só nomes fictícios.
- Deixe a faixa amarela de demonstração visível no começo.
- Se mostrar o `.env`, mostre só o `.env.example`.
