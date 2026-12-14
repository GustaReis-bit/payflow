import { useState } from 'react';
import { jsonBody, type Role, type User } from '../api';
import { useAuth, useUser } from '../auth/auth-context';
import { roles } from '../auth/roles';
import { Button } from '../components/Button';
import { ErrorNotice, ListSkeleton, PageHeader } from '../components/page';
import { Row } from '../components/Row';
import { messageOf, useResource } from '../use-resource';

export function UsersPage() {
  const { call } = useAuth();
  const me = useUser();
  const { data: users, error, reload, setData: setUsers } = useResource<User[]>('/users');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  async function update(id: string, data: { role?: Role; status?: User['status'] }) {
    setSavingId(id);
    setSaveError(null);
    try {
      const saved = await call<User>(`/users/${id}`, jsonBody('PATCH', data));
      setUsers((list) => list?.map((user) => (user.id === id ? saved : user)) ?? null);
    } catch (reason) {
      setSaveError(messageOf(reason));
    } finally {
      setSavingId(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Usuários"
        note="Mudanças de papel e de acesso valem na hora, sem esperar a pessoa sair."
      />
      {saveError && <ErrorNotice message={saveError} />}
      {error && <ErrorNotice message={error} onRetry={reload} />}
      {!users && !error && <ListSkeleton />}

      {users && (
        <ul className="border-line mt-10 border-t">
          {users.map((user, index) => {
            const isMe = user.id === me.id;
            const isActive = user.status === 'active';
            const isSaving = savingId === user.id;
            return (
              <Row key={user.id} index={index}>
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
              </Row>
            );
          })}
        </ul>
      )}
    </>
  );
}
