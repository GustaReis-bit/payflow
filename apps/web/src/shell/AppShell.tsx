import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useOutlet } from 'react-router';
import { useAuth, useUser } from '../auth/auth-context';
import { Button } from '../components/Button';

export function AppShell() {
  const { logout } = useAuth();
  const user = useUser();
  const outlet = useOutlet();
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const previousPath = useRef(pathname);
  const [logoutFailed, setLogoutFailed] = useState(false);

  // Leva o leitor de tela e o teclado para o conteúdo novo ao trocar de página.
  useEffect(() => {
    if (previousPath.current !== pathname) main.current?.focus();
    previousPath.current = pathname;
  }, [pathname]);

  const links = [
    { to: '/', label: 'Início' },
    { to: '/cobrancas', label: 'Cobranças' },
    { to: '/clientes', label: 'Clientes' },
    { to: '/produtos', label: 'Produtos' },
    ...(user.role === 'administrator'
      ? [
          { to: '/usuarios', label: 'Usuários' },
          { to: '/webhooks', label: 'Webhooks' },
        ]
      : []),
    { to: '/status', label: 'Status' },
  ];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5">
      <header className="border-line flex flex-wrap items-center gap-x-8 gap-y-2 border-b py-4">
        <p className="text-xl font-bold tracking-tight">PayFlow</p>
        <nav
          aria-label="Principal"
          className="order-last flex w-full flex-wrap gap-x-6 lg:order-none lg:w-auto"
        >
          {links.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              className="text-muted hover:text-ink aria-[current=page]:text-ink relative py-2 font-medium transition-colors"
            >
              {({ isActive }) => (
                <>
                  {label}
                  {isActive && (
                    <motion.span
                      layoutId="nav"
                      className="bg-up absolute inset-x-0 bottom-0 h-0.5 rounded-full"
                    />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-4">
          <p className="text-muted hidden max-w-40 truncate sm:block">{user.name}</p>
          <Button variant="quiet" onClick={() => logout().catch(() => setLogoutFailed(true))}>
            Sair
          </Button>
        </div>
      </header>
      {logoutFailed && (
        <p role="alert" className="text-down pt-4">
          Não foi possível encerrar a sessão. Sua conta continua aberta; tente de novo.
        </p>
      )}
      <main ref={main} tabIndex={-1} className="flex-1 py-10 outline-none md:py-16">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            {outlet}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
