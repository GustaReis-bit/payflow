export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export type Status = 'checking' | 'up' | 'down' | 'unknown';
export type ServiceName = 'api' | 'postgres' | 'redis';
export interface Reading {
  status: Status;
  latencyMs?: number;
}
export type Snapshot = Record<ServiceName, Reading>;

/** Sem resposta da API não dá para saber o estado do banco nem do Redis. */
const API_DOWN: Snapshot = {
  api: { status: 'down' },
  postgres: { status: 'unknown' },
  redis: { status: 'unknown' },
};

function toReading(detail: unknown): Reading {
  const { status, latencyMs } = (detail ?? {}) as Record<string, unknown>;
  if (status !== 'up' && status !== 'down') return { status: 'unknown' };
  return { status, latencyMs: typeof latencyMs === 'number' ? latencyMs : undefined };
}

export async function checkHealth(): Promise<Snapshot> {
  const startedAt = performance.now();
  try {
    const response = await fetch(`${API_URL}/health/ready`, { signal: AbortSignal.timeout(4000) });
    // 503 também traz o detalhe de cada dependência.
    if (!response.ok && response.status !== 503) return API_DOWN;
    const { details } = await response.json();
    return {
      api: { status: 'up', latencyMs: performance.now() - startedAt },
      postgres: toReading(details?.postgres),
      redis: toReading(details?.redis),
    };
  } catch {
    return API_DOWN;
  }
}
