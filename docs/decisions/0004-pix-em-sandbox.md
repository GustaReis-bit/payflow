# 0004: PIX em sandbox

Data: 14/12/2026. Situação: aceita.

## Orders API do Mercado Pago

A documentação oficial chama a Payments API de legada, então usamos a [Orders API](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/payment-integration/pix). O resto do sistema conhece só a interface `PaymentGateway`.

| Situação da order                            | No PayFlow |
| -------------------------------------------- | ---------- |
| `created`, `processing`, `action_required`   | `pending`  |
| `processed` com detalhe `accredited`         | `approved` |
| `canceled` ou `failed` com detalhe `expired` | `expired`  |
| `canceled`                                   | `canceled` |
| `failed`                                     | `failed`   |
| Outras, como estorno                         | Não altera |

## O navegador nunca define a situação

A tela só pede uma atualização. A API consulta o Mercado Pago, confere o valor e a referência e então muda a cobrança.

## Uma cobrança, um PIX aberto

- O pagamento é gravado antes da chamada externa. Seu id é a referência e a chave de idempotência, então repetir após uma queda não cria outra order.
- Um índice único parcial no Postgres impede dois pagamentos abertos para a mesma cobrança.
- Gerar, confirmar e cancelar travam a linha da cobrança, para que um espere o outro.

## Cancelar primeiro no gateway

Cancelar a cobrança cancela antes o PIX. Se ele acabou de ser pago, a cobrança fica paga e o cancelamento é recusado.

## Barreira contra credencial de produção

Os tokens de teste e de produção têm o mesmo prefixo, e a resposta documentada não traz um campo que os diferencie. A API exige que o link do pagamento contenha `/sandbox/`, como no exemplo oficial. Sem isso, ela cancela a order e não mostra o QR Code.

## Pagador fictício

O nome `APRO` faz o sandbox aprovar o PIX sozinho, sem ninguém pagar. Os dados dos clientes não são enviados.

## Testes com gateway simulado

`src/demo/fake-mercado-pago.ts` imita a Orders API por HTTP, então o adaptador real é testado sem credencial nem internet. Ele também é a base do [modo demonstração](0007-modo-demonstracao.md).

## Pendente: validar no sandbox real

O adaptador segue a documentação, mas nunca rodou com uma credencial de teste: o projeto foi concluído sem conta no Mercado Pago ([decisão 0007](0007-modo-demonstracao.md)). Quem quiser validar precisa confirmar:

- se o link do pagamento contém mesmo `/sandbox/`; se não contiver, a barreira bloqueia todo PIX até ser ajustada;
- se o pagador fictício e a validade de 60 minutos são aceitos;
- como a order de um PIX expirado aparece na consulta.
