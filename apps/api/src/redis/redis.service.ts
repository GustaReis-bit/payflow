import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { ENV, type Env } from '../config/env.js';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;
  private failing = false;

  constructor(@Inject(ENV) env: Env) {
    this.client = new Redis(env.REDIS_URL, {
      // Falha na hora em vez de enfileirar comandos enquanto o Redis está fora.
      enableOfflineQueue: false,
      connectTimeout: 2000,
      commandTimeout: 2000,
    });
    this.client.on('ready', () => {
      this.failing = false;
      this.logger.log('Redis conectado');
    });
    // O ioredis tenta reconectar sozinho; registra só a primeira falha de cada queda.
    this.client.on('error', (error: Error) => {
      if (!this.failing) this.logger.error(`Redis indisponível: ${error.message}`);
      this.failing = true;
    });
  }

  async ping(): Promise<void> {
    await this.client.ping();
  }

  onModuleDestroy(): void {
    this.client.disconnect();
  }
}
