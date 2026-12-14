import { useState } from 'react';
import { jsonBody } from '../api';
import { useAuth } from '../auth/auth-context';
import { Field } from '../components/Field';
import { FormDialog } from '../components/FormDialog';
import { useSubmit } from '../use-submit';
import type { Customer } from './customer';

interface CustomerDialogProps {
  customer?: Customer;
  onClose: () => void;
  onSaved: (customer: Customer) => void;
}

export function CustomerDialog({ customer, onClose, onSaved }: CustomerDialogProps) {
  const { call } = useAuth();
  const [name, setName] = useState(customer?.name ?? '');
  const [email, setEmail] = useState(customer?.email ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [document, setDocument] = useState('');

  const form = useSubmit(async () => {
    const data = { name, email, phone, document: customer && !document ? undefined : document };
    const saved = customer
      ? await call<Customer>(`/customers/${customer.id}`, jsonBody('PATCH', data))
      : await call<Customer>('/customers', jsonBody('POST', data));
    onSaved(saved);
  });

  return (
    <FormDialog
      title={customer ? 'Editar cliente' : 'Novo cliente'}
      submitLabel={customer ? 'Salvar' : 'Cadastrar'}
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
        label="E-mail"
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        autoComplete="off"
        error={form.fields.email}
      />
      <Field
        label="Telefone (opcional)"
        type="tel"
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
        autoComplete="off"
        error={form.fields.phone}
      />
      <Field
        label="CPF ou CNPJ"
        value={document}
        onChange={(event) => setDocument(event.target.value)}
        autoComplete="off"
        hint={
          customer
            ? `Atual: ${customer.document ?? 'ilegível'}. Deixe em branco para manter.`
            : 'Use um documento fictício. Ele é guardado criptografado.'
        }
        error={form.fields.document}
      />
    </FormDialog>
  );
}
