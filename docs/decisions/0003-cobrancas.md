# 0003: Clientes, produtos e cobranças

Data: 14/12/2026. Situação: aceita.

## O total vem sempre da API

A interface envia só os produtos e as quantidades. A API busca os preços e soma em `BigInt`. O total mostrado durante a criação é uma prévia.

## Tabela `invoice_items`

Ela não aparece no escopo original. Guarda o nome e o preço de cada produto no momento da cobrança, para que mudar um produto não altere cobranças antigas.

## "Vencida" é calculada

Guardar essa situação exigiria uma tarefa diária, e a lista ficaria errada se ela falhasse. O cálculo usa a data de São Paulo, porque em UTC a cobrança venceria às 21h da véspera.

## Ninguém marca uma cobrança como paga

A situação `paid` existe no banco, mas nenhuma rota permite escolhê-la. Só a confirmação do gateway a define (ver [0004](0004-pix-em-sandbox.md)).

## Cancelamento em um único comando

O `UPDATE` só vale se a cobrança ainda estiver pendente. Entre pedidos simultâneos, um cancela e os outros recebem 409.

## Nada é apagado

Clientes são arquivados, produtos são desativados e cobranças são canceladas.

## Histórico na mesma transação

A mudança e o registro em `audit_logs` são gravados juntos ou não são gravados.
