import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, jsonBody, request, type Session, type User } from '../api';
import { Button } from '../components/Button';
import { AuthContext, type Auth, type Credentials } from './auth-context';

type State = { phase: 'loading' } | { phase: 'offline' } | { phase: 'ready'; user: User | null };

const channel = new BroadcastChannel('payflow-auth');

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ phase: 'loading' });
  // Só na memória: um script injetado não encontra o token no localStorage.
  const accessToken = useRef<string | null>(null);
  const renewal = useRef<Promise<void> | null>(null);

  const apply = useCallback((session: Session | null) => {
    accessToken.current = session?.accessToken ?? null;
    setState({ phase: 'ready', user: session?.user ?? null });
  }, []);

  /** Cada refresh token vale uma vez: a trava faz as abas renovarem uma depois da outra. */
  const renew = useCallback(() => {
    renewal.current ??= navigator.locks
      .request('payflow-refresh', async () => {
        // keepalive: a resposta com o cookie novo chega mesmo se a página for recarregada.
        apply(await request<Session>('/auth/refresh', { method: 'POST', keepalive: true }));
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) apply(null);
        throw error;
      })
      .finally(() => {
        renewal.current = null;
      });
    return renewal.current;
  }, [apply]);

  const start = useCallback(() => {
    renew().catch((error: unknown) => {
      if (!(error instanceof ApiError && error.status === 401)) setState({ phase: 'offline' });
    });
  }, [renew]);

  useEffect(() => {
    start();
    const onLogout = () => apply(null);
    channel.addEventListener('message', onLogout);
    return () => channel.removeEventListener('message', onLogout);
  }, [start, apply]);

  const user = state.phase === 'ready' ? state.user : null;
  const auth = useMemo<Auth>(() => {
    const open = (path: string) => async (data: Credentials) =>
      apply(await request<Session>(path, jsonBody('POST', data)));
    const send = <T,>(path: string, init?: RequestInit) =>
      request<T>(path, {
        ...init,
        headers: { ...init?.headers, Authorization: `Bearer ${accessToken.current}` },
      });
    return {
      user,
      login: open('/auth/login'),
      register: open('/auth/register'),
      logout: async () => {
        await request('/auth/logout', { method: 'POST' });
        channel.postMessage('logout');
        apply(null);
      },
      call: async (path, init) => {
        try {
          return await send(path, init);
        } catch (error) {
          if (!(error instanceof ApiError && error.status === 401)) throw error;
          await renew();
          return send(path, init);
        }
      },
    };
  }, [user, apply, renew]);

  if (state.phase === 'loading') {
    return (
      <p role="status" className="text-muted grid flex-1 place-items-center">
        Abrindo o PayFlow
      </p>
    );
  }
  if (state.phase === 'offline') {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-5 text-center">
        <title>API fora do ar · PayFlow</title>
        <h1 className="text-4xl font-bold tracking-tight">A API não respondeu</h1>
        <p className="text-muted">Confira se ela está rodando e tente de novo.</p>
        <div className="flex items-center gap-5">
          <Button onClick={start}>Tentar de novo</Button>
          <a href="/status" className="py-2 underline underline-offset-4">
            Ver status
          </a>
        </div>
      </main>
    );
  }
  return <AuthContext value={auth}>{children}</AuthContext>;
}
