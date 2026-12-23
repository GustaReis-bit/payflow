# 0005: Webhooks com fila

Data: 23/12/2026. Situação: aceita.

## O aviso só diz o que consultar

A notificação do Mercado Pago traz a situação da order, mas o PayFlow não a usa. O worker consulta a order no gateway e aplica a mesma conferência de valor e referência da [decisão 0004](0004-pix-em-sandbox.md). Assim, avisos repetidos, atrasados ou fora de ordem não mudam o resultado: um pagamento aprovado não volta a ficar pendente.

## Assinatura

O cálculo segue o [SDK oficial](https://github.com/mercadopago/sdk-nodejs/blob/HEAD/src/utils/webhook/index.ts): HMAC-SHA256 de `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` com a assinatura secreta do painel, comparado em tempo constante.

- Sem `MERCADO_PAGO_WEBHOOK_SECRET`, a rota responde 503 e não guarda nada.
- Assinatura ausente ou errada: 401, sem guardar nada.
- A documentação pede o `data.id` em minúsculas e o SDK usa como veio. A API aceita os dois.
- Avisos antigos não são recusados, porque a documentação diverge sobre a unidade de `ts`. Repetir um aviso velho não tem efeito, já que o estado vem do gateway.

## Guardar antes de processar

1. A API confere a assinatura e grava o evento em `webhook_events`. O `x-request-id` é único, então a mesma entrega repetida vira um evento só.
2. Ela enfileira o id do evento no BullMQ e responde 200. O Mercado Pago exige resposta em até 22 segundos.
3. O worker, em outro processo, consulta a order e atualiza o PIX e a cobrança na mesma transação de antes, com a linha da cobrança travada.

O id do evento também é o id do job, então o mesmo evento não roda duas vezes ao mesmo tempo.

## Falhas

| Situação                               | O que acontece                                                     |
| -------------------------------------- | ------------------------------------------------------------------ |
| Gateway fora do ar ou lento            | Nova tentativa com espera crescente, até 5 vezes. Depois, `failed` |
| Gateway recusa (por exemplo, 404)      | `failed` na hora, sem novas tentativas                             |
| Aviso chega antes de o PIX ser gravado | Nova tentativa até a order aparecer no banco                       |
| Order que não é de um PIX nosso        | `ignored`                                                          |
| Tópico que não é de order              | `ignored`, sem ir para a fila                                      |
| Redis fora do ar                       | O evento fica `received` no banco e a reconciliação o reenfileira  |
| Worker parado                          | O job espera no Redis                                              |

## Reconciliação

Um job agendado roda a cada 5 minutos no worker. Ele reenfileira eventos parados há mais de 1 minuto e consulta no gateway cada PIX que segue aberto. Assim, um pagamento é confirmado mesmo se o webhook nunca chegar.

## Um processo para o worker

O worker é o mesmo código da API, iniciado por `src/worker.ts`. Em desenvolvimento, `pnpm dev` sobe os dois. Ao desligar, o worker espera o job em andamento terminar antes de o banco fechar.

## Pendente: validar com o Mercado Pago real

- Receber um aviso de verdade, por um túnel HTTPS, e confirmar o formato do corpo e o nome do tópico (`order` ou `orders`, a documentação usa os dois).
- Confirmar se as novas tentativas do Mercado Pago repetem o mesmo `x-request-id`. Se não repetirem, cada uma vira um evento, mas sem efeito duplicado.
