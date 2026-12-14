import { Controller, Get, Header, Logger } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  HealthCheck,
  HealthCheckService,
  HealthIndicatorService,
  type HealthIndicatorResult,
} from '@nestjs/terminus';
import { Public } from '../auth/access.js';
import { PrismaService } from '../database/prisma.service.js';
import { RedisService } from '../redis/redis.service.js';

const CHECK_TIMEOUT_MS = 2500;

@Public()
@ApiTags('health')
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    private readonly health: HealthCheckService,
    private readonly indicator: HealthIndicatorService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get('live')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Informa se o processo da API está respondendo' })
  @ApiOkResponse({ schema: { example: { status: 'ok' } } })
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  @HealthCheck()
  @ApiOperation({ summary: 'Informa se Postgres e Redis estão acessíveis (503 se algum falhar)' })
  ready() {
    return this.health.check([
      () => this.probe('postgres', () => this.prisma.ping()),
      () => this.probe('redis', () => this.redis.ping()),
    ]);
  }

  /** A rota é pública: o motivo da falha vai para o log, nunca para a resposta. */
  private async probe(name: string, ping: () => Promise<void>): Promise<HealthIndicatorResult> {
    const check = this.indicator.check(name);
    const startedAt = performance.now();
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        ping(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('tempo esgotado')), CHECK_TIMEOUT_MS);
        }),
      ]);
      return check.up({ latencyMs: Math.round((performance.now() - startedAt) * 10) / 10 });
    } catch (error) {
      this.logger.warn(`${name}: ${error instanceof Error ? error.message : 'erro desconhecido'}`);
      return check.down();
    } finally {
      clearTimeout(timer);
    }
  }
}
