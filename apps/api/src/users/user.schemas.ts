import { z } from 'zod';
import { Role, UserStatus } from '../generated/prisma/enums.js';
import type { UserSelect } from '../generated/prisma/models.js';

const email = z
  .string('Informe o e-mail')
  .trim()
  .toLowerCase()
  .max(254, 'E-mail longo demais')
  .pipe(z.email('Informe um e-mail válido'));

export const registerSchema = z.object({
  name: z.string('Informe o nome').trim().min(2, 'Informe o nome').max(100, 'Nome longo demais'),
  email,
  password: z
    .string('Informe a senha')
    .min(10, 'Use pelo menos 10 caracteres')
    .max(128, 'Use no máximo 128 caracteres'),
});

export const loginSchema = z.object({
  email,
  password: z.string('Informe a senha').min(1, 'Informe a senha').max(128, 'Senha longa demais'),
});

export const updateUserSchema = z
  .object({
    role: z.enum(Role, 'Papel inválido').optional(),
    status: z.enum(UserStatus, 'Situação inválida').optional(),
  })
  .refine((data) => data.role ?? data.status, 'Informe o papel ou a situação');

export const userIdSchema = z.uuid('Identificador inválido');

export const publicUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  role: z.enum(Role),
  status: z.enum(UserStatus),
  createdAt: z.iso.datetime(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type PublicUser = Omit<z.infer<typeof publicUserSchema>, 'createdAt'> & { createdAt: Date };

/** Campos que podem sair da API. O hash da senha nunca entra aqui. */
export const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  createdAt: true,
} satisfies UserSelect;
