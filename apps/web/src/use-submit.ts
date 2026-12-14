import { useRef, useState } from 'react';
import { ApiError } from './api';

/** Envio de formulário: bloqueia o clique duplo e separa o erro geral dos erros de cada campo. */
export function useSubmit(action: () => Promise<void>) {
  const running = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function submit() {
    if (running.current) return;
    running.current = true;
    setSending(true);
    setError(null);
    try {
      await action();
    } catch (reason) {
      setError(
        reason instanceof ApiError ? reason : new ApiError(0, 'Algo deu errado. Tente de novo.'),
      );
    } finally {
      running.current = false;
      setSending(false);
    }
  }

  const fields = error?.fields ?? {};
  const message = error && Object.keys(fields).length === 0 ? error.message : null;
  return { submit, sending, fields, message, error };
}
