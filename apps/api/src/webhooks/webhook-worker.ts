import {
  Inject,
  Injectable,
  Logger,
  Module,
  type OnApplicationBootstrap,
  type BeforeApplicationShutdown,
} from '@nestjs/common';
import { UnrecoverableError, Worker } from 'bullmq';
import { ConfigModule } from '../config/config.module.js';
import { ENV, type Env } from '../config/env.js';
import { DatabaseModule } from '../database/database.module.js';
import { ATTEMPTS, QUEUE_NAME, WebhookQueue } from './webhook-queue.js';
import { WebhooksModule } from './webhooks.module.js';
import { WebhooksService } from './webhooks.service.js';

/** Consome a fila em outro processo, para que a API só receba e responda rápido. */
@Injectable()
export class WebhookWorker implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly logger = new Logger(WebhookWorker.name);
  private worker?: Worker;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly webhooks: WebhooksService,
    private readonly queue: WebhookQueue,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.worker = new Worker<{ eventId?: string }>(
      QUEUE_NAME,
      (job) =>
        job.name === 'reconcile'
          ? this.webhooks.reconcile()
          : this.webhooks.process(job.data.eventId!),
      { connection: { url: this.env.REDIS_URL, maxRetriesPerRequest: null }, concurrency: 5 },
    );
    this.worker.on('failed', (job, error) => {
      if (!job?.data.eventId) return;
      this.logger.warn(
        `Evento ${job.data.eventId}, tentativa ${job.attemptsMade}: ${error.message}`,
      );
      if (error instanceof UnrecoverableError || job.attemptsMade >= ATTEMPTS) {
        void this.webhooks.markFailed(job.data.eventId);
      }
    });
    this.worker.on('error', (error) => this.logger.warn(`Worker: ${error.message}`));
    await this.queue.scheduleReconcile();
    this.logger.log('Worker de webhooks no ar');
  }

  /** Espera o job em andamento terminar antes de o banco e a fila fecharem. */
  async beforeApplicationShutdown(): Promise<void> {
    await this.worker?.close();
  }
}

@Module({ imports: [ConfigModule, DatabaseModule, WebhooksModule], providers: [WebhookWorker] })
export class WorkerModule {}
