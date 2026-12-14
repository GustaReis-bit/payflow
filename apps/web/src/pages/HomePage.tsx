import { motion } from 'motion/react';
import { Link } from 'react-router';
import { useUser } from '../auth/auth-context';
import { roles } from '../auth/roles';

const shortcuts = [
  { to: '/cobrancas', label: 'Cobranças', note: 'Veja o que está pendente, vencido ou cancelado.' },
  { to: '/clientes', label: 'Clientes', note: 'Encontre uma pessoa ou empresa e suas cobranças.' },
  { to: '/produtos', label: 'Produtos', note: 'Consulte o que é cobrado e por quanto.' },
];

export function HomePage() {
  const user = useUser();
  return (
    <>
      <title>Início · PayFlow</title>
      <h1 className="text-5xl leading-none font-bold tracking-tight text-balance wrap-anywhere md:text-7xl">
        Olá, {user.name.split(' ')[0]}
      </h1>
      <p className="text-muted mt-4 text-lg wrap-anywhere">Você entrou com {user.email}.</p>

      <ul className="border-line mt-12 border-t">
        {shortcuts.map(({ to, label, note }, index) => (
          <motion.li
            key={to}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.06 * index, duration: 0.3 }}
            className="border-line border-b"
          >
            <Link
              to={to}
              className="group hover:text-up flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 py-5 transition-colors"
            >
              <span className="text-3xl font-bold tracking-tight transition-transform duration-300 group-hover:translate-x-3 motion-reduce:transform-none">
                {label}
              </span>
              <span className="text-muted">{note}</span>
            </Link>
          </motion.li>
        ))}
      </ul>

      <h2 className="mt-14 text-2xl font-semibold">Seu papel no PayFlow</h2>
      <ol className="border-line mt-5 border-t">
        {roles.map(({ value, label, ability }, index) => {
          const isMine = value === user.role;
          return (
            <motion.li
              key={value}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2 + 0.06 * index, duration: 0.3 }}
              aria-current={isMine || undefined}
              className={`border-line grid gap-x-6 gap-y-1 border-b py-5 sm:grid-cols-[12rem_1fr_auto] ${isMine ? '' : 'text-muted'}`}
            >
              <h3 className={`text-lg font-semibold ${isMine ? 'text-up' : ''}`}>{label}</h3>
              <p>{ability}</p>
              {isMine && <p className="text-up font-semibold">Seu papel</p>}
            </motion.li>
          );
        })}
      </ol>
    </>
  );
}
