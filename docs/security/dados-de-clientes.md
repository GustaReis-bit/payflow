# Proteção dos dados de clientes

Use somente dados fictícios.

## CPF e CNPJ

- O documento é cifrado com AES-256-GCM antes de ir para o banco, com um valor aleatório novo a cada gravação.
- A chave fica só na variável `DOCUMENT_ENCRYPTION_KEY`.
- A API nunca devolve o documento inteiro, apenas os últimos dígitos.
- O dígito verificador é conferido, inclusive no CNPJ alfanumérico.

## Histórico de ações

`audit_logs` guarda quem agiu, a ação e os nomes dos campos alterados. Nome, e-mail, telefone e documento de clientes não entram nos registros.

## Mercado Pago

O gateway recebe só o valor e um identificador interno. O pagador enviado é fictício e fixo.

Dos webhooks, a API guarda só o tópico, a ação, o id da order e o `x-request-id`. O corpo da notificação não é guardado.

## Permissões

Qualquer conta ativa consulta clientes, produtos e cobranças. Só operator e administrator criam ou alteram.

## Limitações conhecidas

- **Perder a chave torna os documentos irrecuperáveis.** Os clientes continuam na lista, sem o documento.
- Ainda não existe troca de chave. O formato guardado tem um número de versão para permitir isso depois.
- Não é possível buscar por documento nem detectar documentos repetidos, porque cada gravação gera um texto diferente.
- Nome, e-mail e telefone ficam sem criptografia no banco.
