import { DEMO_MODE } from '../api';

export function SandboxBanner() {
  return (
    <aside
      aria-label="Aviso de ambiente"
      className="bg-sandbox text-canvas sticky top-0 z-10 px-5 py-2 text-center text-sm font-semibold"
    >
      {DEMO_MODE
        ? 'Demonstração com Mercado Pago simulado. Dados fictícios, nenhum pagamento real.'
        : 'Ambiente de testes (sandbox). Dados fictícios, nenhum pagamento real.'}
    </aside>
  );
}
