import { motion } from 'motion/react';
import { useUser } from '../auth/auth-context';
import { roles } from '../auth/roles';
import { Dashboard } from '../dashboard/Dashboard';

export function HomePage() {
  const user = useUser();
  return (
    <>
      <title>Início · PayFlow</title>
      <h1 className="text-5xl leading-none font-bold tracking-tight text-balance wrap-anywhere md:text-7xl">
        Olá, {user.name.split(' ')[0]}
      </h1>
      <p className="text-muted mt-4 text-lg wrap-anywhere">Você entrou com {user.email}.</p>

      <Dashboard />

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
