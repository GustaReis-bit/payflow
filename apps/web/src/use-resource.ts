import { useIsPresent } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from './api';
import { useAuth } from './auth/auth-context';

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Algo deu errado. Tente de novo.';

/** Busca um endereço da API. Ao mudar o endereço, mantém os dados antigos até os novos chegarem. */
export function useResource<T>(path: string) {
  const { call } = useAuth();
  const isPresent = useIsPresent();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Na animação de saída, a página antiga já lê o endereço da nova: não busca de novo.
    if (!isPresent) return;
    let current = true;
    call<T>(path).then(
      (result) => {
        if (!current) return;
        setData(result);
        setError(null);
      },
      (reason: unknown) => current && setError(messageOf(reason)),
    );
    return () => {
      current = false; // Uma resposta atrasada não sobrescreve a busca mais nova.
    };
  }, [call, path, attempt, isPresent]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { data, error, reload, setData };
}
