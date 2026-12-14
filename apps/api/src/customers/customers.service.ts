import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { recordAudit } from '../audit/audit.js';
import { PAGE_SIZE, pageArgs, type Page } from '../common/pagination.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Customer, Prisma } from '../generated/prisma/client.js';
import type {
  CreateCustomerInput,
  CustomerView,
  ListCustomersQuery,
  UpdateCustomerInput,
} from './customer.schemas.js';
import { decryptDocument, encryptDocument, maskDocument } from './document.js';

@Injectable()
export class CustomersService {
  private readonly logger = new Logger(CustomersService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async list({ page, search, archived }: ListCustomersQuery): Promise<Page<CustomerView>> {
    const where: Prisma.CustomerWhereInput = {
      archivedAt: archived === 'true' ? { not: null } : null,
      OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ],
    };
    const [customers, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...pageArgs(page),
      }),
      this.prisma.customer.count({ where }),
    ]);
    return { items: customers.map((c) => this.toView(c)), total, page, pageSize: PAGE_SIZE };
  }

  async get(id: string): Promise<CustomerView> {
    const customer = await this.prisma.customer.findUnique({ where: { id } });
    if (!customer) throw new NotFoundException('Cliente não encontrado');
    return this.toView(customer);
  }

  async create(input: CreateCustomerInput, actorUserId: string): Promise<CustomerView> {
    const { document, phone, ...data } = input;
    const customer = await this.prisma.$transaction(async (tx) => {
      const created = await tx.customer.create({
        data: { ...data, phone: phone || null, documentEncrypted: this.encrypt(document) },
      });
      await recordAudit(tx, { actorUserId, action: 'customer.created', targetId: created.id });
      return created;
    });
    return this.toView(customer);
  }

  async update(id: string, input: UpdateCustomerInput, actorUserId: string): Promise<CustomerView> {
    const { document, phone, archived, ...data } = input;
    const customer = await this.prisma.$transaction(async (tx) => {
      const current = await tx.customer.findUnique({ where: { id } });
      if (!current) throw new NotFoundException('Cliente não encontrado');
      const updated = await tx.customer.update({
        where: { id },
        data: {
          ...data,
          phone: phone === undefined ? undefined : phone || null,
          documentEncrypted: document && this.encrypt(document),
          archivedAt: archived === undefined ? undefined : archived ? new Date() : null,
        },
      });
      await recordAudit(tx, {
        actorUserId,
        action: 'customer.updated',
        targetId: id,
        metadata: { fields: Object.keys(input) },
      });
      return updated;
    });
    return this.toView(customer);
  }

  private encrypt(document: string): string {
    return encryptDocument(document, this.env.DOCUMENT_ENCRYPTION_KEY);
  }

  private toView(customer: Customer): CustomerView {
    const { id, name, email, phone, archivedAt, createdAt } = customer;
    return {
      id,
      name,
      email,
      phone,
      document: this.maskedDocument(customer),
      archived: archivedAt !== null,
      createdAt: createdAt.toISOString(),
    };
  }

  /** Com a chave errada, a lista continua abrindo, só sem o documento. */
  private maskedDocument({ id, documentEncrypted }: Customer): string | null {
    try {
      return maskDocument(decryptDocument(documentEncrypted, this.env.DOCUMENT_ENCRYPTION_KEY));
    } catch {
      this.logger.error(`Documento ilegível do cliente ${id}: confira DOCUMENT_ENCRYPTION_KEY`);
      return null;
    }
  }
}
