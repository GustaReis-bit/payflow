import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { recordAudit } from '../audit/audit.js';
import { hashPassword } from '../auth/password.js';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import type { Role } from '../generated/prisma/enums.js';
import {
  publicUserSelect,
  type PublicUser,
  type RegisterInput,
  type UpdateUserInput,
} from './user.schemas.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findActive(id: string): Promise<PublicUser | null> {
    return this.prisma.user.findUnique({
      where: { id, status: 'active' },
      select: publicUserSelect,
    });
  }

  list(): Promise<PublicUser[]> {
    return this.prisma.user.findMany({
      select: publicUserSelect,
      orderBy: { createdAt: 'desc' },
      take: 200, // shortcut: mostra os 200 mais recentes, paginar quando a demo passar disso.
    });
  }

  async create({ password, ...data }: RegisterInput, role: Role = 'viewer'): Promise<PublicUser> {
    const passwordHash = await hashPassword(password);
    try {
      return await this.prisma.user.create({
        data: { ...data, role, passwordHash },
        select: publicUserSelect,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Já existe uma conta com este e-mail');
      }
      throw error;
    }
  }

  async update(id: string, data: UpdateUserInput, actorId: string): Promise<PublicUser> {
    return this.prisma.$transaction(async (tx) => {
      // O bloqueio faz duas alterações simultâneas passarem uma de cada vez por esta regra.
      const admins = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM users WHERE role = 'administrator' AND status = 'active'
        ORDER BY id FOR UPDATE`;
      const user = await tx.user.findUnique({ where: { id } });
      if (!user) throw new NotFoundException('Usuário não encontrado');

      const next = { role: data.role ?? user.role, status: data.status ?? user.status };
      const isLastAdmin = admins.length === 1 && admins[0]!.id === id;
      if (isLastAdmin && (next.role !== 'administrator' || next.status !== 'active')) {
        throw new ConflictException('O sistema precisa de pelo menos um administrator ativo');
      }
      if (next.status === 'inactive') {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      const updated = await tx.user.update({
        where: { id },
        data: next,
        select: publicUserSelect,
      });
      await recordAudit(tx, {
        actorUserId: actorId,
        action: 'user.updated',
        targetId: id,
        metadata: { from: { role: user.role, status: user.status }, to: next },
      });
      return updated;
    });
  }
}
