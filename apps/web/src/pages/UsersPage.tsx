import { motion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { jsonBody, type Role, type User } from '../api';
import { useAuth, useUser } from '../auth/auth-context';
import { roles } from '../auth/roles';
import { Button } from '../components/Button';

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'Algo deu errado. Tente de novo.';

export function UsersPage() {
  const { call } = useAuth();
  const me = useUser();
  const [users, setUsers] = useState<User[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(
    () =>
      call<User[]>('/users').then(
        (list) => {
          setUsers(list);
          setError(null);
        },
        (reason: unknown) => setError(messageOf(reason)),
      ),
    [call],
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function update(id: string, data: { role?: Role; status?: User['status'] }) {
    setSavingId(id);
    setError(null);
    try {
      const saved = await call<User>(`/users/${id}`, jsonBody('PATCH', data));
      setUsers((list) => list?.map((user) => (user.id === id ? saved : user)) ?? null);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setSavingId(null);
    }
  }

  return (
    <>
      <title>Usuários · PayFlow</title>
      <h1 className="text-5xl leading-none font-bold tracking-tight">Usuários</h1>
      <p className="text-muted mt-4 text-lg">
        Mudanças de papel e de acesso valem na hora, sem esperar a pessoa sair.
      </p>

      {error && (
        <div
          role="alert"
          className="border-down mt-8 flex flex-wrap items-center gap-4 rounded-lg border p-4"
        >
          <p className="flex-1">{error}</p>
          {!users && (
            <Button variant="quiet" onClick={load}>
              Tentar de novo
            </Button>
          )}
        </div>
      )}

      {!users && !error && (
        <div role="status" aria-label="Carregando usuários" className="mt-10 space-y-3">
          {[0, 1, 2].map((row) => (
            <div key={row} className="bg-surface h-20 animate-pulse rounded-lg" />
          ))}
        </div>
      )}

      {users && (
        <ul className="border-line mt-10 border-t">
          {users.map((user, index) => {
            const isMe = user.id === me.id;
            const isActive = user.status === 'active';
            const isSaving = savingId === user.id;
            return (
              <motion.li
                key={user.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index, 8) * 0.04, duration: 0.25 }}
                className="border-line flex flex-wrap items-center gap-x-6 gap-y-3 border-b py-4"
              >
                <div className="min-w-0 flex-1 basis-60">
                  <h2 className="truncate text-lg font-semibold">
                    {user.name}
                    {isMe && <span className="text-up"> (você)</span>}
                  </h2>
                  <p className="text-muted truncate">{user.email}</p>
                </div>
                <p className={`w-full sm:w-24 ${isActive ? 'text-up' : 'text-down'}`}>
                  {isActive ? 'Ativo' : 'Desativado'}
                </p>
                <select
                  aria-label={`Papel de ${user.name}`}
                  value={user.role}
                  disabled={isMe || isSaving}
                  onChange={(event) => update(user.id, { role: event.target.value as Role })}
                  className="bg-surface border-line rounded-lg border px-3 py-2 disabled:opacity-50"
                >
                  {roles.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <Button
                  variant="quiet"
                  disabled={isMe || isSaving}
                  aria-label={`${isActive ? 'Desativar' : 'Reativar'} ${user.name}`}
                  onClick={() => update(user.id, { status: isActive ? 'inactive' : 'active' })}
                  className="w-24"
                >
                  {isActive ? 'Desativar' : 'Reativar'}
                </Button>
              </motion.li>
            );
          })}
        </ul>
      )}
    </>
  );
}
