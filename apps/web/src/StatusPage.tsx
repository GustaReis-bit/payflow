import { AnimatePresence, motion } from 'motion/react';
import { SandboxBanner } from './components/SandboxBanner';
import { ServiceNode } from './components/ServiceNode';
import { Wire } from './components/Wire';
import { API_URL, type Snapshot } from './health/check-health';
import { useHealth } from './health/use-health';

function describe(snapshot: Snapshot | undefined): { title: string; detail: string } {
  if (!snapshot) return { title: 'Verificando os serviços', detail: 'Consultando a API.' };
  if (snapshot.api.status === 'down') {
    return {
      title: 'A API não respondeu',
      detail: 'Confira se ela está rodando. A página tenta de novo sozinha.',
    };
  }
  const down = [
    snapshot.postgres.status !== 'up' && 'Postgres',
    snapshot.redis.status !== 'up' && 'Redis',
  ].filter(Boolean);
  if (down.length === 0) {
    return { title: 'Tudo no ar', detail: 'A API alcança o banco e a fila.' };
  }
  return {
    title: `${down.join(' e ')} fora do ar`,
    detail: 'A API responde, mas não está pronta para receber cobranças.',
  };
}

export function StatusPage() {
  const { history, isChecking, refresh } = useHealth();
  const latest = history.at(-1);
  const snapshot = latest?.snapshot;
  const { title, detail } = describe(snapshot);
  const api = snapshot?.api.status ?? 'checking';

  return (
    <div className="flex min-h-dvh flex-col">
      <SandboxBanner />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5">
        <p className="text-xl font-bold tracking-tight">PayFlow</p>
        <a
          href={`${API_URL}/docs`}
          className="decoration-line hover:decoration-ink py-2 underline decoration-2 underline-offset-4 transition-colors"
        >
          Documentação da API
        </a>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-10 px-5 py-8 md:gap-16">
        <section className="flex flex-col items-start gap-6 md:flex-row md:items-end md:justify-between">
          <div role="status">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -16 }}
                transition={{ duration: 0.25 }}
              >
                <h1 className="text-5xl leading-none font-bold tracking-tight text-balance md:text-7xl">
                  {title}
                </h1>
                <p className="text-muted mt-4 max-w-prose text-lg">{detail}</p>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex shrink-0 flex-col items-start gap-2 md:items-end">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => void refresh()}
              aria-disabled={isChecking}
              className="bg-ink text-canvas hover:bg-up cursor-pointer rounded-lg px-5 py-3 font-semibold transition-colors"
            >
              Verificar agora
            </motion.button>
            <p className="text-muted font-mono text-sm tabular-nums">
              {latest
                ? `Última leitura ${latest.at.toLocaleTimeString('pt-BR')}`
                : 'Aguardando leitura'}
            </p>
          </div>
        </section>

        <section
          aria-label="Serviços"
          className="flex flex-col items-stretch md:h-96 md:flex-row md:items-center"
        >
          <div className="border-line rounded-lg border border-dashed p-4 md:w-44">
            <h2 className="text-lg leading-tight font-semibold">Interface</h2>
            <p className="text-muted text-sm">Este navegador</p>
          </div>
          <Wire ends={[api]} />
          <div className="md:w-64">
            <ServiceNode name="api" title="API" role="NestJS" history={history} />
          </div>
          <Wire
            ends={[snapshot?.postgres.status ?? 'checking', snapshot?.redis.status ?? 'checking']}
          />
          <div className="grid grid-cols-2 gap-3 md:h-full md:w-64 md:grid-cols-1 md:items-center">
            <ServiceNode name="postgres" title="Postgres" role="Banco de dados" history={history} />
            <ServiceNode name="redis" title="Redis" role="Fila e cache" history={history} />
          </div>
        </section>
      </main>

      <footer className="text-muted mx-auto w-full max-w-6xl px-5 py-6 text-sm">
        Projeto de portfólio. A página verifica os serviços a cada 5 segundos.
      </footer>
    </div>
  );
}
