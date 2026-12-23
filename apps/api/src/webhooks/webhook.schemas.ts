import { z } from 'zod';
import { pageOf, pageSchema } from '../common/pagination.js';
import { WebhookEventStatus } from '../generated/prisma/enums.js';

/** Só o que o processamento usa. O resto do corpo é ignorado e não é guardado. */
export const notificationSchema = z.object({
  type: z.string().max(50),
  action: z.string().max(100).default(''),
  live_mode: z.boolean().default(false),
});
export type Notification = z.output<typeof notificationSchema>;

export const listEventsSchema = z.object({
  page: pageSchema,
  status: z.enum(WebhookEventStatus, 'Situação inválida').optional(),
});
export type ListEventsQuery = z.output<typeof listEventsSchema>;

export const eventSchema = z.object({
  id: z.uuid(),
  topic: z.string(),
  action: z.string(),
  resourceId: z.string(),
  liveMode: z.boolean(),
  status: z.enum(WebhookEventStatus),
  attempts: z.int(),
  lastError: z.string().nullable(),
  receivedAt: z.iso.datetime(),
  processedAt: z.iso.datetime().nullable(),
});
export type EventView = z.output<typeof eventSchema>;
export const eventPageSchema = pageOf(eventSchema);
