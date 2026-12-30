import { createServer, type IncomingMessage, type Server } from 'node:http';

interface FakeOrder {
  id: string;
  external_reference: string;
  total_amount: string;
  status: string;
  status_detail: string;
  transactions: { payments: object[] };
}

/**
 * Mercado Pago simulado, no formato da documentação da Orders API. Usado pelos testes e pelo
 * modo demonstração (pnpm dev:demo); nunca fala com o Mercado Pago de verdade.
 */
export class FakeMercadoPago {
  orders = new Map<string, FakeOrder>();
  /** Chave de idempotência de cada pedido de criação recebido. */
  createKeys: string[] = [];
  createBodies: string[] = [];
  /** Responde à próxima criação com este erro; com `afterCreating`, a order existe mesmo assim. */
  nextCreateError: { status: number; afterCreating?: boolean } | null = null;
  /** Status de erro das próximas consultas de order, um por consulta. */
  getErrors: number[] = [];
  ticketUrl = 'https://www.mercadopago.com.br/sandbox/payments/1/ticket';
  private byKey = new Map<string, FakeOrder>();
  private server: Server;

  constructor() {
    this.server = createServer(async (req, res) => {
      const [status, body] = this.handle(req, await readBody(req));
      res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    });
  }

  async listen(port = 0): Promise<string> {
    await new Promise<void>((resolve) => this.server.listen(port, '127.0.0.1', resolve));
    const address = this.server.address();
    if (!address || typeof address === 'string') throw new Error('Porta desconhecida');
    return `http://127.0.0.1:${address.port}`;
  }

  close(): void {
    this.server.close();
    this.server.closeAllConnections();
  }

  reset(): void {
    this.orders.clear();
    this.byKey.clear();
    this.createKeys = [];
    this.createBodies = [];
    this.nextCreateError = null;
    this.getErrors = [];
    this.ticketUrl = 'https://www.mercadopago.com.br/sandbox/payments/1/ticket';
  }

  set(id: string, status: string, status_detail: string): void {
    Object.assign(this.orders.get(id)!, { status, status_detail });
  }

  private handle(req: IncomingMessage, body: string): [number, object] {
    const [, root, resource, id, action] = (req.url ?? '').split('/');
    // Só para os testes de navegador: o equivalente a pagar no aplicativo do banco.
    if (root === '__pay') {
      this.set(resource!, 'processed', 'accredited');
      return [200, {}];
    }
    if (!req.headers.authorization) return [401, failure('invalid_credentials')];
    const key = String(req.headers['x-idempotency-key'] ?? '');
    if (req.method === 'POST' && !key) return [400, failure('empty_required_header')];
    if (req.method === 'POST' && !id) return this.create(key, body);

    const getError = req.method === 'GET' && this.getErrors.shift();
    if (getError) return [getError, failure('erro_simulado')];
    const order = this.orders.get(id!);
    if (!order || resource !== 'orders') return [404, failure('order_not_found')];
    if (action === 'cancel') {
      if (!['created', 'action_required'].includes(order.status)) {
        return [409, failure('cannot_cancel_order')];
      }
      this.set(order.id, 'canceled', 'canceled_transaction');
    }
    return [200, order];
  }

  private create(key: string, body: string): [number, object] {
    this.createKeys.push(key);
    this.createBodies.push(body);
    const error = this.nextCreateError;
    this.nextCreateError = null;
    if (error && !error.afterCreating) return [error.status, failure('erro_simulado')];

    let order = this.byKey.get(key);
    if (!order) {
      const { external_reference, total_amount } = JSON.parse(body);
      const id = `ORDFAKE${this.orders.size + 1}X${Date.now()}`;
      const payment_method = {
        id: 'pix',
        type: 'bank_transfer',
        ticket_url: this.ticketUrl,
        qr_code: `PIX-DE-TESTE-${id}`,
        qr_code_base64: '',
      };
      order = {
        id,
        external_reference,
        total_amount,
        status: 'action_required',
        status_detail: 'waiting_transfer',
        transactions: { payments: [{ payment_method }] },
      };
      this.orders.set(id, order);
      this.byKey.set(key, order);
    }
    return error ? [error.status, failure('erro_simulado')] : [201, order];
  }
}

const failure = (code: string) => ({ errors: [{ code, message: code }] });

async function readBody(req: IncomingMessage): Promise<string> {
  let text = '';
  for await (const chunk of req) text += String(chunk);
  return text;
}
