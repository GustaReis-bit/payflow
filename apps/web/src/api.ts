export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
/** Ligado pelo pnpm dev:demo. A API recusa a simulação quando o modo dela está desligado. */
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

export type Role = 'administrator' | 'operator' | 'viewer';
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: 'active' | 'inactive';
  createdAt: string;
}
export interface Session {
  accessToken: string;
  user: User;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Mensagem de cada campo recusado pela validação. */
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** Chamada simples à API. O cookie do refresh token só é enviado para /auth. */
export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { credentials: 'include', ...init }).catch(
    () => {
      throw new ApiError(0, 'A API não respondeu. Confira a conexão e tente de novo.');
    },
  );
  if (response.status === 204) return undefined as T;
  if (response.ok && response.headers.get('content-type')?.startsWith('text/csv')) {
    return (await response.text()) as T;
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(response.status, body.message ?? 'Algo deu errado.', body.errors);
  }
  return body;
}

export function jsonBody(method: 'POST' | 'PATCH', data: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  };
}
