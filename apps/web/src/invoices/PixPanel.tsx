import { motion } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { DEMO_MODE } from '../api';
import { useAuth, useUser } from '../auth/auth-context';
import { Button } from '../components/Button';
import { useSubmit } from '../use-submit';
import type { InvoiceDetail } from './invoice';

const REFRESH_MS = 4000;

interface PixPanelProps {
  invoice: InvoiceDetail;
  onChange: (invoice: InvoiceDetail) => void;
}

/** Mostra o PIX da cobrança: gerar, pagar e confirmar. A situação sempre vem da API. */
export function PixPanel({ invoice, onChange }: PixPanelProps) {
  const { call } = useAuth();
  const canEdit = useUser().role !== 'viewer';
  const { id, status, pix } = invoice;
  const isOpen = status === 'pending' || status === 'overdue';
  const qrCode = isOpen && pix?.status === 'pending' ? pix.qrCode : null;
  const secondsLeft = useSecondsLeft(qrCode ? (pix?.expiresAt ?? null) : null);
  const isWaiting = qrCode !== null && secondsLeft > 0;
  const refreshFailed = useRefresh(id, qrCode !== null && canEdit, onChange);

  const form = useSubmit(async () => {
    onChange(await call<InvoiceDetail>(`/invoices/${id}/pix`, { method: 'POST' }));
  });

  if (status === 'paid') return <Paid />;
  if (!isOpen || (!isWaiting && !canEdit)) return null;

  return (
    <section aria-labelledby="pix" className="border-line bg-surface rounded-lg border p-6">
      <h2 id="pix" className="text-2xl font-semibold">
        PIX de teste
      </h2>
      {isWaiting ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-5 flex flex-wrap items-start gap-x-8 gap-y-6"
        >
          <div className="rounded-lg bg-white p-4">
            <QRCodeSVG
              value={qrCode}
              size={184}
              title="QR Code do PIX de teste"
              className="block h-auto max-w-full"
            />
          </div>
          <div className="min-w-0 flex-1 basis-60">
            <p className="text-sandbox font-semibold">
              Ambiente de testes: não pague com dinheiro real.
            </p>
            <CopyCode code={qrCode} />
            <p className="text-muted mt-5">
              Expira em{' '}
              <span role="timer" className="text-ink font-semibold tabular-nums">
                {formatSeconds(secondsLeft)}
              </span>
            </p>
            <p role="status" className="text-muted mt-1">
              {refreshFailed
                ? 'Não foi possível consultar o Mercado Pago agora. Tentando de novo.'
                : 'A confirmação aparece aqui sozinha.'}
            </p>
            {DEMO_MODE && canEdit && <SimulatePayment invoiceId={id} />}
          </div>
        </motion.div>
      ) : (
        <>
          <p className="text-muted mt-2">
            {pix?.status === 'expired' || qrCode
              ? 'O PIX anterior expirou. Gere outro para receber esta cobrança.'
              : DEMO_MODE
                ? 'Gere um QR Code no Mercado Pago simulado. Nenhum valor real é cobrado.'
                : 'Gere um QR Code no sandbox do Mercado Pago. Nenhum valor real é cobrado.'}
          </p>
          <Button onClick={form.submit} aria-disabled={form.sending} className="mt-5">
            {form.sending ? 'Gerando PIX' : pix ? 'Gerar novo PIX' : 'Gerar PIX'}
          </Button>
          {form.message && (
            <p role="alert" className="text-down mt-4">
              {form.message}
            </p>
          )}
        </>
      )}
    </section>
  );
}

/** Faz o papel do aplicativo do banco. A tela muda só quando a API confirma o pagamento. */
function SimulatePayment({ invoiceId }: { invoiceId: string }) {
  const { call } = useAuth();
  const [sent, setSent] = useState(false);
  const form = useSubmit(async () => {
    if (sent) return;
    await call(`/invoices/${invoiceId}/pix/simulate-payment`, { method: 'POST' });
    setSent(true);
  });

  return (
    <div className="border-line mt-5 border-t pt-5">
      <Button
        variant="quiet"
        onClick={form.submit}
        aria-disabled={form.sending || sent}
        className="px-5"
      >
        {form.sending ? 'Pagando' : 'Simular pagamento'}
      </Button>
      <p role="status" className="text-muted mt-2 text-sm">
        {sent
          ? 'Pagamento simulado. Aguardando o aviso do Mercado Pago simulado.'
          : 'Demonstração: paga este PIX no Mercado Pago simulado.'}
      </p>
      {form.message && (
        <p role="alert" className="text-down mt-2">
          {form.message}
        </p>
      )}
    </div>
  );
}

function CopyCode({ code }: { code: string }) {
  const [feedback, setFeedback] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setFeedback('Código copiado.');
    } catch {
      setFeedback('Não foi possível copiar. Selecione o código e copie.');
    }
  }

  return (
    <div className="mt-4">
      <div className="flex gap-3">
        <input
          readOnly
          aria-label="Código PIX copia e cola"
          value={code}
          onFocus={(event) => event.target.select()}
          className="border-muted/60 bg-canvas min-w-0 flex-1 rounded-lg border px-3 py-2 font-mono text-sm"
        />
        <Button variant="quiet" onClick={copy}>
          Copiar
        </Button>
      </div>
      <p role="status" className="text-up mt-2 min-h-5 text-sm">
        {feedback}
      </p>
    </div>
  );
}

function Paid() {
  return (
    <section
      role="status"
      className="border-up bg-surface flex items-center gap-5 rounded-lg border p-6"
    >
      <svg aria-hidden="true" viewBox="0 0 48 48" className="stroke-up size-14 shrink-0">
        <motion.circle
          cx={24}
          cy={24}
          r={21}
          fill="none"
          strokeWidth={3}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        />
        <motion.path
          d="M15 25 L22 32 L34 17"
          fill="none"
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ delay: 0.45, duration: 0.35, ease: 'easeOut' }}
        />
      </svg>
      <div>
        <h2 className="text-2xl font-semibold">Pagamento confirmado</h2>
        <p className="text-muted mt-1">
          {DEMO_MODE
            ? 'Confirmado pelo Mercado Pago simulado, na demonstração.'
            : 'Confirmado pelo Mercado Pago, em ambiente de testes.'}
        </p>
      </div>
    </section>
  );
}

const formatSeconds = (total: number) =>
  `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;

function useSecondsLeft(expiresAt: string | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return expiresAt ? Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000)) : 0;
}

/** Consulta a API de tempos em tempos enquanto houver PIX aberto e a aba estiver visível. */
function useRefresh(
  invoiceId: string,
  enabled: boolean,
  onChange: (invoice: InvoiceDetail) => void,
): boolean {
  const { call } = useAuth();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    let timer = setTimeout(refresh, REFRESH_MS);

    async function refresh() {
      if (!document.hidden) {
        try {
          const path = `/invoices/${invoiceId}/pix/refresh`;
          const invoice = await call<InvoiceDetail>(path, { method: 'POST' });
          if (!current) return;
          setFailed(false);
          onChange(invoice);
        } catch {
          if (!current) return;
          setFailed(true);
        }
      }
      timer = setTimeout(refresh, REFRESH_MS);
    }

    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [call, invoiceId, enabled, onChange]);

  return failed;
}
