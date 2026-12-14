import { Body, Controller, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { z } from 'zod';
import { ENV, type Env } from '../config/env.js';
import {
  loginSchema,
  publicUserSchema,
  registerSchema,
  type LoginInput,
  type RegisterInput,
} from '../users/user.schemas.js';
import { Public } from './access.js';
import { AuthService, type Session } from './auth.service.js';

export const REFRESH_COOKIE = 'payflow_refresh';

const sessionSchema = z.object({ accessToken: z.string(), user: publicUserSchema });
type SessionBody = Pick<Session, 'accessToken' | 'user'>;

@Public()
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly cookie: CookieOptions;

  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) env: Env,
  ) {
    this.cookie = {
      httpOnly: true,
      sameSite: 'strict',
      secure: env.NODE_ENV === 'production',
      path: '/auth',
    };
  }

  @Post('register')
  @UseGuards(ThrottlerGuard)
  @ApiOperation({ summary: 'Cria uma conta com o papel viewer e abre a sessão' })
  @ApiCreatedResponse({ standardSchema: sessionSchema })
  @ApiConflictResponse({ description: 'E-mail já cadastrado' })
  @ApiTooManyRequestsResponse({ description: 'Muitas tentativas' })
  async register(
    @Body({ schema: registerSchema }) input: RegisterInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionBody> {
    return this.respond(response, await this.auth.register(input));
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @ApiOperation({ summary: 'Abre uma sessão' })
  @ApiOkResponse({ standardSchema: sessionSchema })
  @ApiUnauthorizedResponse({ description: 'E-mail ou senha incorretos' })
  @ApiTooManyRequestsResponse({ description: 'Muitas tentativas' })
  async login(
    @Body({ schema: loginSchema }) input: LoginInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionBody> {
    return this.respond(response, await this.auth.login(input));
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiCookieAuth(REFRESH_COOKIE)
  @ApiOperation({ summary: 'Troca o refresh token do cookie e devolve um novo token de acesso' })
  @ApiOkResponse({ standardSchema: sessionSchema })
  @ApiUnauthorizedResponse({ description: 'Sessão inválida, expirada ou encerrada' })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionBody> {
    return this.respond(response, await this.auth.refresh(request.cookies[REFRESH_COOKIE]));
  }

  @Post('logout')
  @HttpCode(204)
  @ApiCookieAuth(REFRESH_COOKIE)
  @ApiOperation({ summary: 'Encerra a sessão atual' })
  @ApiNoContentResponse()
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(request.cookies[REFRESH_COOKIE]);
    response.clearCookie(REFRESH_COOKIE, this.cookie);
  }

  private respond(response: Response, session: Session): SessionBody {
    const { accessToken, refreshToken, expiresAt, user } = session;
    response.cookie(REFRESH_COOKIE, refreshToken, { ...this.cookie, expires: expiresAt });
    response.setHeader('Cache-Control', 'no-store');
    return { accessToken, user };
  }
}
