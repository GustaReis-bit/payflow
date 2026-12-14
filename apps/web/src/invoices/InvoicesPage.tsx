import { Link } from 'react-router';
import { useUser } from '../auth/auth-context';
import { PageHeader } from '../components/page';
import { InvoiceList } from './InvoiceList';

export function InvoicesPage() {
  const canEdit = useUser().role !== 'viewer';
  return (
    <>
      <PageHeader
        title="Cobranças"
        action={
          canEdit && (
            <Link
              to="/cobrancas/nova"
              className="bg-ink text-canvas hover:bg-up rounded-lg px-5 py-3 font-semibold transition-colors"
            >
              Nova cobrança
            </Link>
          )
        }
      />
      <InvoiceList />
    </>
  );
}
