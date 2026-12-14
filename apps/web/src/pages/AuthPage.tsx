import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { ApiError } from '../api';
import { useAuth } from '../auth/auth-context';
import { FlowField } from '../auth/FlowField';
import { Button } from '../components/Button';
import { Field } from '../components/Field';

const copy = {
  login: {
    title: 'Entrar',
    submit: 'Entrar',
    sending: 'Entrando',
    question: 'Ainda não tem conta?',
    link: 'Criar conta',
    to: '/criar-conta',
  },
  register: {
    title: 'Criar conta',
    submit: 'Criar conta',
    sending: 'Criando conta',
    question: 'Já tem conta?',
    link: 'Entrar',
    to: '/entrar',
  },
};

export function AuthPage() {
  const { pathname, state: origin } = useLocation();
  const mode = pathname === '/criar-conta' ? 'register' : 'login';
  const text = copy[mode];
  const auth = useAuth();
  const form = useRef<HTMLFormElement>(null);
  const [sending, setSending] = useState(false);
  // O modo acompanha o erro: ao trocar de tela, o erro da outra deixa de valer.
  const [failure, setFailure] = useState<{ mode: string; error: ApiError } | null>(null);
  const error = failure?.mode === mode ? failure.error : null;
  const fields = error?.fields ?? {};

  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [failure]);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const data = new FormData(event.currentTarget);
    setSending(true);
    setFailure(null);
    try {
      await auth[mode]({
        name: String(data.get('name') ?? ''),
        email: String(data.get('email')),
        password: String(data.get('password')),
      });
    } catch (reason) {
      const unexpected = new ApiError(0, 'Algo deu errado. Tente de novo.');
      setFailure({ mode, error: reason instanceof ApiError ? reason : unexpected });
      setSending(false);
    }
  }

  const hasFieldErrors = Object.keys(fields).length > 0;

  return (
    <div className="flex flex-1 items-center">
      <title>{`${text.title} · PayFlow`}</title>
      <main className="mx-auto w-full max-w-md px-5 py-10 lg:mx-0 lg:ml-[8vw] lg:shrink-0 lg:px-0">
        <p className="text-xl font-bold tracking-tight">PayFlow</p>
        <motion.div
          initial={false}
          animate={error ? { x: [0, -8, 7, -4, 2, 0] } : { x: 0 }}
          transition={{ duration: 0.4 }}
          className={`bg-surface mt-5 rounded-lg border p-6 transition-colors duration-500 sm:p-8 ${error ? 'border-down' : 'border-line'}`}
        >
          <h1 className="text-4xl font-bold tracking-tight">{text.title}</h1>
          <form ref={form} onSubmit={submit} noValidate className="mt-6 flex flex-col">
            <AnimatePresence initial={false}>
              {mode === 'register' && (
                <motion.div
                  key="name"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="-mx-2 overflow-hidden px-2"
                >
                  <div className="pt-1 pb-5">
                    <Field label="Nome" name="name" autoComplete="name" error={fields.name} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <Field
              label="E-mail"
              name="email"
              type="email"
              autoComplete="email"
              error={fields.email}
            />
            <div className="mt-5">
              <Field
                label="Senha"
                name="password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                hint={mode === 'register' ? 'Pelo menos 10 caracteres.' : undefined}
                error={fields.password}
              />
            </div>
            {error && !hasFieldErrors && (
              <p role="alert" className="text-down mt-5">
                {error.message}
              </p>
            )}
            <Button type="submit" aria-disabled={sending} className="mt-6 w-full">
              {sending ? text.sending : text.submit}
            </Button>
          </form>
        </motion.div>
        <div className="mt-5 flex flex-wrap justify-between gap-x-6 gap-y-2">
          <p className="text-muted">
            {text.question}{' '}
            <Link to={text.to} state={origin} className="text-ink underline underline-offset-4">
              {text.link}
            </Link>
          </p>
          <Link to="/status" className="text-muted hover:text-ink underline underline-offset-4">
            Status
          </Link>
        </div>
      </main>
      <div className="relative hidden flex-1 self-stretch lg:block">
        <FlowField state={error ? 'failed' : sending ? 'sending' : 'idle'} />
      </div>
    </div>
  );
}
