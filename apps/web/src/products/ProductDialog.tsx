import { useState } from 'react';
import { jsonBody } from '../api';
import { useAuth } from '../auth/auth-context';
import { Field } from '../components/Field';
import { FormDialog } from '../components/FormDialog';
import { formatMoney } from '../format';
import { useSubmit } from '../use-submit';
import type { Product } from './product';

interface ProductDialogProps {
  product?: Product;
  onClose: () => void;
  onSaved: () => void;
}

export function ProductDialog({ product, onClose, onSaved }: ProductDialogProps) {
  const { call } = useAuth();
  const [name, setName] = useState(product?.name ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [priceCents, setPriceCents] = useState(product?.priceCents ?? 0);

  const form = useSubmit(async () => {
    const data = { name, description, priceCents };
    if (product) await call(`/products/${product.id}`, jsonBody('PATCH', data));
    else await call('/products', jsonBody('POST', data));
    onSaved();
  });

  return (
    <FormDialog
      title={product ? 'Editar produto' : 'Novo produto'}
      submitLabel={product ? 'Salvar' : 'Cadastrar'}
      form={form}
      onClose={onClose}
    >
      <Field
        label="Nome"
        value={name}
        onChange={(event) => setName(event.target.value)}
        autoComplete="off"
        error={form.fields.name}
      />
      <Field
        label="Descrição (opcional)"
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        autoComplete="off"
        error={form.fields.description}
      />
      <Field
        label="Preço"
        inputMode="numeric"
        value={formatMoney(priceCents)}
        // Os dígitos entram pelos centavos, como em um caixa eletrônico.
        onChange={(event) =>
          setPriceCents(Number(event.target.value.replace(/\D/g, '').slice(0, 11)))
        }
        // Sem isso, um clique no meio do valor colocaria os dígitos no lugar errado.
        onSelect={({ currentTarget: input }) => {
          const end = input.value.length;
          if (input.selectionStart === input.selectionEnd && input.selectionEnd !== end) {
            input.setSelectionRange(end, end);
          }
        }}
        autoComplete="off"
        hint={product ? 'Cobranças já criadas mantêm o preço antigo.' : undefined}
        error={form.fields.priceCents}
      />
    </FormDialog>
  );
}
