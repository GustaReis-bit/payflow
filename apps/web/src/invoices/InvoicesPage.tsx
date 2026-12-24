import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useAuth, useUser } from '../auth/auth-context';
import { Button } from '../components/Button';
import { PageHeader } from '../components/page';
import { messageOf } from '../use-resource';
import { InvoiceList } from './InvoiceList';

export function InvoicesPage() {
  const canEdit = useUser().role !== 'viewer';
  const { call } = useAuth();
  const [params] = useSearchParams();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  /** Baixa a planilha com o filtro que está na tela. */
  const exportCsv = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const status = params.get('status');
      const query = status && status !== 'all' ? `?status=${status}` : '';
      const csv = await call<string>(`/invoices/export.csv${query}`);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      link.download = `cobrancas-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      setExportError(messageOf(error));
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Cobranças"
        action={
          canEdit && (
            <>
              <Button
                variant="quiet"
                className="px-5 py-3 text-base"
                onClick={exportCsv}
                disabled={exporting}
              >
                {exporting ? 'Exportando' : 'Exportar CSV'}
              </Button>
              <Link
                to="/cobrancas/nova"
                className="bg-ink text-canvas hover:bg-up rounded-lg px-5 py-3 font-semibold transition-colors"
              >
                Nova cobrança
              </Link>
            </>
          )
        }
      />
      {exportError && (
        <p role="alert" className="text-down mt-4">
          {exportError}
        </p>
      )}
      <InvoiceList />
    </>
  );
}
