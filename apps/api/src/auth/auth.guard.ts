import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Role } from '../generated/prisma/enums.js';
import { UsersService } from '../users/users.service.js';
import { PUBLIC_KEY, ROLES_KEY, type AuthenticatedRequest } from './access.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, targets)) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Faça login para continuar');

    const payload = await this.jwt.verifyAsync<{ sub: string }>(token).catch(() => null);
    // O papel vem do banco, não do token: mudanças e desativações valem na hora.
    const user = payload && (await this.users.findActive(payload.sub));
    if (!user) throw new UnauthorizedException('Sessão inválida ou expirada');
    request.user = user;

    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, targets);
    if (roles && !roles.includes(user.role)) {
      throw new ForbiddenException('Seu papel não permite esta ação');
    }
    return true;
  }
}
