# 0007: Modo demonstração com Mercado Pago simulado

Data: 30/12/2026. Situação: aceita.

## Contexto

O PIX foi construído sobre a Orders API do Mercado Pago, mas validar no sandbox real exige criar uma conta no Mercado Pago. Para um projeto de portfólio, decidimos não criar essa conta. Quem avalia o projeto também precisa ver o fluxo completo sem credencial nenhuma.

## Decisão

`pnpm dev:demo` liga o modo demonstração (`DEMO_MODE=true`). Nele:

- a própria API sobe o Mercado Pago simulado (`src/demo/fake-mercado-pago.ts`), o mesmo usado nos testes, em `127.0.0.1:3102`;
- a API fala com ele pelo **mesmo adaptador** do Mercado Pago real (`MercadoPagoGateway`), por HTTP, então criar a order, ler o QR Code, consultar e cancelar passam pelo código de produção;
- o botão **Simular pagamento** faz o papel do aplicativo do banco: `POST /invoices/:id/pix/simulate-payment` marca a order como paga no simulado e envia à API um webhook assinado com HMAC, como o Mercado Pago faria;
- a cobrança só muda quando o worker processa o aviso e consulta o gateway. O botão nunca muda o status diretamente.

```mermaid
sequenceDiagram
  participant T as Tela
  participant A as API
  participant S as Mercado Pago simulado
  participant W as Worker
  T->>A: Gerar PIX
  A->>S: POST /v1/orders
  T->>A: Simular pagamento
  A->>S: Marca a order como paga
  A->>A: Webhook assinado (fila)
  W->>S: GET /v1/orders/:id
  W->>W: Confirma o pagamento e a cobrança
  T->>A: Consulta a cada 4 s
  A-->>T: Pagamento confirmado
```

## Salvaguardas

- O modo só liga por variável de ambiente, e a API recusa subir com `DEMO_MODE=true` em `NODE_ENV=production` ou com o gateway apontando para fora de `127.0.0.1`.
- Fora do modo, a rota de simular responde 404 para qualquer papel. Um teste garante isso.
- A faixa do topo e os textos do PIX dizem "Mercado Pago simulado".
- Os testes de interface rodam neste modo, então o fluxo da demonstração é verificado a cada PR.

## Consequências

- A integração **não foi validada no sandbox real**. As dúvidas listadas na [decisão 0004](0004-pix-em-sandbox.md#pendente-validar-no-sandbox-real) continuam abertas.
- Para usar o sandbox de verdade, basta rodar `pnpm dev` com o Access Token de teste no `.env`. Nada muda no código.
