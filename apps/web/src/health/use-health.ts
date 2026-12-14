import { useCallback, useEffect, useRef, useState } from 'react';
import { checkHealth, type Snapshot } from './check-health';

const INTERVAL_MS = 5000;
export const HISTORY_SIZE = 24;

export interface Sample {
  id: number;
  at: Date;
  snapshot: Snapshot;
}

/** Consulta a API a cada 5 s e guarda as últimas leituras. Pausa com a aba escondida. */
export function useHealth() {
  const [history, setHistory] = useState<Sample[]>([]);
  const [isChecking, setIsChecking] = useState(true);
  const running = useRef(false);
  const nextId = useRef(0);

  const refresh = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setIsChecking(true);
    const snapshot = await checkHealth();
    const sample = { id: nextId.current++, at: new Date(), snapshot };
    setHistory((previous) => [...previous, sample].slice(-HISTORY_SIZE));
    setIsChecking(false);
    running.current = false;
  }, []);

  useEffect(() => {
    const tick = () => {
      if (!document.hidden) void refresh();
    };
    const first = setTimeout(tick);
    const timer = setInterval(tick, INTERVAL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [refresh]);

  return { history, isChecking, refresh };
}
