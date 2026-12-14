import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { jsonBody } from '../api';
import { useAuth } from '../auth/auth-context';
import { AnimatedMoney } from '../components/AnimatedMoney';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { ErrorNotice, ListSkeleton, PageHeader } from '../components/page';
import type { Customer } from '../customers/customer';
import { dayFromNow, formatMoney } from '../format';
import type { Product } from '../products/product';
import { useResource } from '../use-resource';
import { useSubmit } from '../use-submit';
import type { InvoiceDetail } from './invoice';
import { Picker } from './Picker';

/** Vindo da página de um cliente (?cliente=id), espera os dados dele antes de abrir o formulário. */
export function NewInvoicePage() {
  const customerId = useSearchParams()[0].get('cliente');
  return customerId ? <WithCustomer id={customerId} /> : <InvoiceForm />;
}

function WithCustomer({ id }: { id: string }) {
  const { data, error, reload } = useResource<Customer>(`/customers/${encodeURIComponent(id)}`);
  if (error) return <ErrorNotice message={error} onRetry={reload} />;
  return data ? <InvoiceForm initialCustomer={data} /> : <ListSkeleton />;
}

interface Line {
  product: Product;
  quantity: number;
}

function InvoiceForm({ initialCustomer = null }: { initialCustomer?: Customer | null }) {
  const { call } = useAuth();
  const navigate = useNavigate();
  const [customer, setCustomer] = useState(initialCustomer);
  const [lines, setLines] = useState<Line[]>([]);
  const [dueAt, setDueAt] = useState(() => dayFromNow(7));

  // Prévia: o valor que vale é o que a API calcula com os preços do banco.
  const total = lines.reduce((sum, line) => sum + line.product.priceCents * line.quantity, 0);

  const form = useSubmit(async () => {
    const items = lines.map(({ product, quantity }) => ({ productId: product.id, quantity }));
    const data = { customerId: customer?.id ?? '', dueAt, items };
    const { id } = await call<InvoiceDetail>('/invoices', jsonBody('POST', data));
    void navigate(`/cobrancas/${id}`, { replace: true });
  });
  const itemsError = Object.entries(form.fields).find(([field]) => field.startsWith('items'))?.[1];

  const setQuantity = (id: string, quantity: number) =>
    setLines((all) => all.map((l) => (l.product.id === id ? { ...l, quantity } : l)));

  return (
    <>
      <PageHeader title="Nova cobrança" />
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.submit();
        }}
        className="mt-10 grid items-start gap-x-16 gap-y-10 lg:grid-cols-[1fr_20rem]"
      >
        <div className="min-w-0 space-y-10">
          <section aria-labelledby="cliente">
            <h2 id="cliente" className="mb-4 text-2xl font-semibold">
              Cliente
            </h2>
            {customer ? (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="border-line bg-surface flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4"
              >
                <div className="min-w-0">
                  <p className="font-semibold wrap-anywhere">{customer.name}</p>
                  <p className="text-muted wrap-anywhere">{customer.email}</p>
                </div>
                <Button variant="quiet" onClick={() => setCustomer(null)}>
                  Trocar cliente
                </Button>
              </motion.div>
            ) : (
              <Picker<Customer>
                label="Buscar cliente"
                path="/customers"
                emptyText="Nenhum cliente encontrado."
                describe={({ name, email }) => ({ title: name, detail: email })}
                onPick={setCustomer}
              />
            )}
            {form.fields.customerId && (
              <p role="alert" className="text-down mt-3">
                {form.fields.customerId}
              </p>
            )}
          </section>

          <section aria-labelledby="produtos">
            <h2 id="produtos" className="mb-4 text-2xl font-semibold">
              Produtos
            </h2>
            <ul>
              <AnimatePresence initial={false}>
                {lines.map(({ product, quantity }) => (
                  <motion.li
                    key={product.id}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="border-line flex flex-wrap items-center gap-x-4 gap-y-3 border-b px-1 py-3">
                      <div className="min-w-0 flex-1 basis-40">
                        <p className="font-semibold wrap-anywhere">{product.name}</p>
                        <p className="text-muted tabular-nums">{formatMoney(product.priceCents)}</p>
                      </div>
                      <input
                        type="number"
                        autoFocus
                        onFocus={(event) => event.target.select()}
                        min={1}
                        max={1000}
                        aria-label={`Quantidade de ${product.name}`}
                        value={quantity || ''}
                        onChange={(event) =>
                          setQuantity(
                            product.id,
                            Math.min(1000, Math.max(0, Math.trunc(Number(event.target.value)))),
                          )
                        }
                        className="border-muted/60 w-20 rounded-lg border bg-transparent px-3 py-2 tabular-nums"
                      />
                      <p className="w-32 text-right font-semibold tabular-nums">
                        {formatMoney(product.priceCents * quantity)}
                      </p>
                      <Button
                        variant="quiet"
                        aria-label={`Remover ${product.name}`}
                        onClick={() =>
                          setLines((all) => all.filter((l) => l.product.id !== product.id))
                        }
                      >
                        Remover
                      </Button>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
            <div className={lines.length > 0 ? 'mt-5' : ''}>
              <Picker<Product>
                key={lines.length} // Limpa a busca depois de cada escolha.
                label="Buscar produto"
                path="/products"
                emptyText="Nenhum produto para adicionar."
                describe={({ name, priceCents }) => ({
                  title: name,
                  detail: formatMoney(priceCents),
                })}
                exclude={lines.map((line) => line.product.id)}
                onPick={(product) => setLines((all) => [...all, { product, quantity: 1 }])}
              />
            </div>
            {itemsError && (
              <p role="alert" className="text-down mt-3">
                {itemsError}
              </p>
            )}
          </section>
        </div>

        <aside
          aria-label="Resumo"
          className="bg-surface border-line rounded-lg border p-6 lg:sticky lg:top-16"
        >
          <p className="text-muted">Total</p>
          <p className="mt-1 text-4xl font-bold tracking-tight wrap-anywhere">
            <AnimatedMoney cents={total} />
          </p>
          <div className="mt-6">
            <Field
              label="Vencimento"
              type="date"
              min={dayFromNow(0)}
              value={dueAt}
              onChange={(event) => setDueAt(event.target.value)}
              error={form.fields.dueAt}
            />
          </div>
          {form.message && (
            <p role="alert" className="text-down mt-5">
              {form.message}
            </p>
          )}
          <Button type="submit" aria-disabled={form.sending} className="mt-6 w-full">
            {form.sending ? 'Criando cobrança' : 'Criar cobrança'}
          </Button>
        </aside>
      </form>
    </>
  );
}
