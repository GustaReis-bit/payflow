# 0006: Dashboard e exportação

Data: 23/12/2026. Situação: aceita.

## Números vindos do banco

`GET /dashboard` agrega tudo no Postgres com SQL (`SUM` e `COUNT` sobre centavos em `BIGINT`). O navegador só desenha o que recebe. Assim o painel nunca diverge dos dados gravados.

| Indicador        | Como é calculado                                                            |
| ---------------- | --------------------------------------------------------------------------- |
| Recebido         | Pagamentos aprovados cujo `paid_at` cai no período, no horário de São Paulo |
| Emitido          | Cobranças criadas no período                                                |
| Em aberto agora  | Cobranças pendentes com vencimento a partir de hoje, sem olhar o período    |
| Vencido agora    | Cobranças pendentes com vencimento antes de hoje                            |
| Conversão do PIX | PIX gerados no período que foram pagos                                      |
| Recebido por dia | Série com todos os dias do período, inclusive os sem pagamento              |
| Clientes         | Os 5 que mais pagaram no período                                            |

O período vai de 1 dia a 1 ano. Os filtros ficam na URL, então um link abre o mesmo recorte.

## Gráfico sem biblioteca

As barras são um SVG simples animado com o `motion`, que o projeto já usa. Uma tabela escondida dá os mesmos valores para leitores de tela.

## CSV

`GET /invoices/export.csv` usa os filtros da lista e é liberado para administrator e operator.

- Ponto e vírgula, BOM e CRLF: abre direto no Excel em português.
- Sem documento, e-mail ou telefone do cliente.
- Células que começam com `=`, `+`, `-`, `@`, tab ou CR recebem um apóstrofo, para o Excel não executar fórmulas.
- Até 10 mil linhas.

## Limitações

- Sem cache: cada abertura do painel faz 7 consultas, o que serve para o volume de uma demonstração.
- Sem comparação com o período anterior e sem recorte por produto.
