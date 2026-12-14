import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../database/prisma.service.js';
import type { LoginInput, PublicUser, RegisterInput } from '../users/user.schemas.js';
import { UsersService } from '../users/users.service.js';
import { hashPassword, verifyPassword } from './password.js';

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

export interface Session {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  user: PublicUser;
}

// O token é aleatório (256 bits), então SHA-256 basta: não há senha fraca para adivinhar.
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly decoyHash = hashPassword(randomUUID());

  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly jwt: JwtService,
  ) {}

  async register(input: RegisterInput): Promise<Session> {
    return this.openSession(await this.users.create(input));
  }

  async login({ email, password }: LoginInput): Promise<Session> {
    const found = await this.prisma.user.findUnique({ where: { email } });
    // Sem usuário, confere um hash qualquer: o tempo de resposta não revela quais e-mails existem.
    const matches = await verifyPassword(found?.passwordHash ?? (await this.decoyHash), password);
    const user = found && matches ? await this.users.findActive(found.id) : null;
    if (!user) throw new UnauthorizedException('E-mail ou senha incorretos');
    return this.openSession(user);
  }

  async refresh(token: string | undefined): Promise<Session> {
    const invalid = new UnauthorizedException('Sessão inválida ou expirada');
    if (!token) throw invalid;
    const tokenHash = hashToken(token);
    const now = new Date();

    const session = await this.prisma.$transaction(async (tx) => {
      // Consumo atômico: de duas renovações simultâneas com o mesmo token, só uma passa daqui.
      const [used] = await tx.refreshToken.updateManyAndReturn({
        where: { tokenHash, usedAt: null, revokedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (!used) return null;
      const refreshToken = randomBytes(32).toString('base64url');
      await tx.refreshToken.create({
        data: {
          userId: used.userId,
          sessionId: used.sessionId,
          tokenHash: hashToken(refreshToken),
          expiresAt: used.expiresAt, // A renovação não estende a sessão além dos 7 dias do login.
        },
      });
      return { refreshToken, userId: used.userId, expiresAt: used.expiresAt };
    });

    if (!session) {
      await this.revokeIfReused(tokenHash);
      throw invalid;
    }
    const user = await this.users.findActive(session.userId);
    if (!user) throw invalid;
    const { refreshToken, expiresAt } = session;
    return { accessToken: await this.signAccess(user), refreshToken, expiresAt, user };
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    const found = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (found) await this.revokeSession(found.sessionId);
  }

  /** Um token já usado que reaparece pode ter sido roubado: encerra a sessão inteira. */
  private async revokeIfReused(tokenHash: string): Promise<void> {
    const found = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!found?.usedAt || found.revokedAt) return;
    await this.revokeSession(found.sessionId);
    this.logger.warn({
      event: 'session.token_reused',
      sessionId: found.sessionId,
      userId: found.userId,
    });
  }

  private async revokeSession(sessionId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async openSession(user: PublicUser): Promise<Session> {
    const refreshToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_MS);
    await this.prisma.refreshToken.deleteMany({
      where: { userId: user.id, expiresAt: { lt: new Date() } },
    });
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        sessionId: randomUUID(),
        tokenHash: hashToken(refreshToken),
        expiresAt,
      },
    });
    return { accessToken: await this.signAccess(user), refreshToken, expiresAt, user };
  }

  private signAccess(user: PublicUser): Promise<string> {
    return this.jwt.signAsync({ sub: user.id });
  }
}
