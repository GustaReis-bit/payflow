import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { Queue } from 'bullmq';
import { ENV, type Env } from '../config/env.js';

export const QUEUE_NAME = 'webhooks';
export const ATTEMPTS = 5;
const RECONCILE_EVERY_MS = 5 * 60_000;

/** Fila no Redis entre a API, que recebe os webhooks, e o worker, que os processa. */
@Injectable()
export class WebhookQueue implements OnApplicationShutdown {
  private readonly logger = new Logger(WebhookQueue.name);
  private readonly queue: Queue;

  constructor(@Inject(ENV) env: Env) {
    this.queue = new Queue(QUEUE_NAME, {
      // Falha na hora se o Redis cair: o evento já está no banco e a reconciliação o recupera.
      connection: { url: env.REDIS_URL, enableOfflineQueue: false },
      defaultJobOptions: {
        attempts: ATTEMPTS,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: true,
        removeOnFail: true, // O histórico fica em webhook_events.
      },
    });
    this.queue.on('error', (error) => this.logger.warn(`Fila indisponível: ${error.message}`));
  }

  /** O id do evento é o id do job: enfileirar duas vezes não processa duas vezes ao mesmo tempo. */
  async add(eventId: string): Promise<void> {
    await this.queue.add('process', { eventId }, { jobId: eventId });
  }

  async scheduleReconcile(): Promise<void> {
    await this.queue.upsertJobScheduler(
      'reconcile',
      // Sem startDate, o BullMQ roda a primeira assim que o worker sobe, disputando com os testes.
      { every: RECONCILE_EVERY_MS, startDate: Date.now() + RECONCILE_EVERY_MS },
      { name: 'reconcile', opts: { attempts: 1 } },
    );
  }

  /** Só para os testes. */
  async clear(): Promise<void> {
    await this.queue.obliterate({ force: true });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.queue.close();
  }
}
