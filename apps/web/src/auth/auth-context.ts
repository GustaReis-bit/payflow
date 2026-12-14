import { createContext, use } from 'react';
import type { User } from '../api';

export interface Credentials {
  name?: string;
  email: string;
  password: string;
}

export interface Auth {
  user: User | null;
  login: (data: Credentials) => Promise<void>;
  register: (data: Credentials) => Promise<void>;
  logout: () => Promise<void>;
  /** Chamada autenticada: renova o token de acesso quando ele vence. */
  call: <T>(path: string, init?: RequestInit) => Promise<T>;
}

export const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const auth = use(AuthContext);
  if (!auth) throw new Error('useAuth precisa estar dentro de AuthProvider');
  return auth;
}

/** Para telas que só existem com a sessão aberta. */
export function useUser(): User {
  const { user } = useAuth();
  if (!user) throw new Error('useUser precisa de uma sessão aberta');
  return user;
}
