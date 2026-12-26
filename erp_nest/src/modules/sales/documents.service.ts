import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, In } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { InventoryItem, StockTransaction } from '../inventory/entities/inventory.entity.js';
import type { LineDto, ListQuery, OrderDto, OrderPatch, OrderStatusDto, QuotationDto, QuotationPatch } from './dto/sales.dto.js';
import {
  Customer, PriceRule, Quotation, QuotationItem, SalesInvoice, SalesOrder, SalesOrderItem, SalesPayment,
} from './entities/sales.entities.js';
import { priceLine, totals } from './pricing.js';
import type { PricedLine } from './pricing.js';

const VALID_DAYS = 30;
export const today = () => new Date().toLocaleDateString('en-CA');
const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const NEXT_QUOTE = { draft: ['sent'], sent: ['approved', 'rejected'], approved: [], rejected: [], converted: [] } as const;
const NEXT_ORDER = { open: ['picked', 'cancelled'], picked: ['packed', 'cancelled'], packed: ['shipped', 'cancelled'], shipped: [], cancelled: [] } as const;
const COMMITTED = "o.status IN ('open','picked','packed')";

@Injectable()
export class DocumentsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  get manager() { return this.db.manager; }

  /** Inventory products with the stock that is still free to sell. */
  async products(m: EntityManager = this.db.manager) {
    const rows: Record<string, string | number>[] = await m.query(`
      SELECT i.id, i.sku, i.name,
        i.quantity - COALESCE((SELECT SUM(l.quantity) FROM sales_order_items l
          JOIN sales_orders o ON o.id = l.order_id WHERE l.product_id = i.id AND ${COMMITTED}), 0) AS available,
        COALESCE((SELECT SUM(g.quantity) FROM goods_receipts g WHERE g.item_id = i.id AND g.status <> 'available'), 0) AS inTransit
      FROM inventory_items i ORDER BY i.sku`);
    return rows.map((r) => ({
      id: Number(r.id), sku: String(r.sku), name: String(r.name),
      available: Math.max(0, Number(r.available)), inTransit: Number(r.inTransit),
    }));
  }

  private async customer(m: EntityManager, id: number) {
    const customer = await m.findOneBy(Customer, { id });
    if (!customer) throw new NotFoundException('Customer not found');
    if (customer.status !== 'active') throw new BadRequestException('This customer is inactive');
    return customer;
  }

  /** The only place amounts come from: client-supplied prices and totals are never accepted. */
  async price(m: EntityManager, customerId: number, items: LineDto[], day = today()): Promise<PricedLine[]> {
    const customer = await this.customer(m, customerId);
    const ids = items.map((i) => i.productId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Each product can appear only once');
    const products = await m.findBy(InventoryItem, { id: In(ids) });
    if (products.length !== ids.length) throw new BadRequestException('One of the products does not exist');
    const rules = await m.findBy(PriceRule, { status: 'active' });
    return items.map((item) => {
      const line = priceLine(item, customer, rules, day);
      if (!line) throw new BadRequestException(`No price rule covers ${products.find((p) => p.id === item.productId)?.sku} at this quantity`);
      return line;
    });
  }

  // ---- quotations ----
  private filtered<T extends Quotation | SalesOrder>(entity: new () => T, q: ListQuery) {
    const qb = this.db.getRepository(entity).createQueryBuilder('d')
      .leftJoinAndSelect('d.items', 'l')
      .innerJoin(Customer, 'c', 'c.id = d.customerId');
    if (q.search) qb.andWhere('(d.number LIKE :s OR c.companyName LIKE :s)', { s: `%${q.search}%` });
    if (q.status) qb.andWhere('d.status = :status', { status: q.status });
    if (q.customerId) qb.andWhere('d.customerId = :customerId', { customerId: q.customerId });
    const sort = q.sort === 'number' || q.sort === 'totalAmount' ? q.sort : 'id';
    return qb.orderBy(`d.${sort}`, q.order).skip((q.page - 1) * q.limit).take(q.limit);
  }
  async quotations(q: ListQuery) {
    const [items, total] = await this.filtered(Quotation, q).getManyAndCount();
    return { items, total, page: q.page, limit: q.limit };
  }
  async quotation(id: number, m: EntityManager = this.db.manager) {
    const found = await m.findOne(Quotation, { where: { id }, relations: { items: true } });
    if (!found) throw new NotFoundException('Quotation not found');
    return found;
  }
  private async lockQuotation(m: EntityManager, id: number) {
    const locked = await m.findOne(Quotation, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!locked) throw new NotFoundException('Quotation not found');
    return this.quotation(id, m);
  }

  createQuotation(dto: QuotationDto, userId: number) {
    const quotationDate = dto.quotationDate ?? today();
    const validUntil = dto.validUntil ?? addDays(quotationDate, VALID_DAYS);
    if (validUntil < quotationDate) throw new BadRequestException('Valid-until date is before the quotation date');
    return this.db.transaction(async (m) => {
      const lines = await this.price(m, dto.customerId, dto.items);
      const saved = await m.save(m.create(Quotation, {
        number: randomUUID(), customerId: dto.customerId, quotationDate, validUntil, status: dto.status ?? 'draft',
        description: dto.description ?? null, createdBy: userId, ...totals(lines),
      }));
      await m.update(Quotation, saved.id, { number: `Q-${2000 + saved.id}` });
      await m.save(QuotationItem, lines.map((l) => ({ ...l, quotationId: saved.id })));
      return this.quotation(saved.id, m);
    });
  }

  private async rewriteQuotation(m: EntityManager, quote: Quotation, customerId: number, items: LineDto[]) {
    const lines = await this.price(m, customerId, items);
    await m.delete(QuotationItem, { quotationId: quote.id });
    await m.save(QuotationItem, lines.map((l) => ({ ...l, quotationId: quote.id })));
    await m.update(Quotation, quote.id, { customerId, ...totals(lines) });
  }

  updateQuotation(id: number, dto: QuotationPatch) {
    return this.db.transaction(async (m) => {
      const quote = await this.lockQuotation(m, id);
      if (quote.status !== 'draft') throw new ConflictException('Only a draft quotation can be changed');
      if (dto.validUntil && dto.validUntil < quote.quotationDate) throw new BadRequestException('Valid-until date is before the quotation date');
      const patch = {
        ...(dto.validUntil !== undefined && { validUntil: dto.validUntil }),
        ...(dto.description !== undefined && { description: dto.description }),
      };
      if (Object.keys(patch).length) await m.update(Quotation, id, patch);
      if (dto.items || dto.customerId) await this.rewriteQuotation(m, quote, dto.customerId ?? quote.customerId, dto.items ?? quote.items!);
      return this.quotation(id, m);
    });
  }

  /** Add, change (quantity) or remove (null) one line of a draft quotation; the whole document is re-priced. */
  changeQuotationItem(id: number, change: { add?: LineDto; itemId?: number; quantity?: number | null }) {
    return this.db.transaction(async (m) => {
      const quote = await this.lockQuotation(m, id);
      if (quote.status !== 'draft') throw new ConflictException('Only a draft quotation can be changed');
      await this.rewriteQuotation(m, quote, quote.customerId, applyChange(quote.items!, change));
      return this.quotation(id, m);
    });
  }

  setQuotationStatus(id: number, status: 'sent' | 'approved' | 'rejected') {
    return this.db.transaction(async (m) => {
      const quote = await this.lockQuotation(m, id);
      if (!(NEXT_QUOTE[quote.status] as readonly string[]).includes(status)) {
        throw new ConflictException(`A ${quote.status} quotation cannot become ${status}`);
      }
      if (status === 'approved' && quote.validUntil < today()) throw new ConflictException('This quotation has expired');
      await m.update(Quotation, id, { status });
      return this.quotation(id, m);
    });
  }

  async removeQuotation(id: number) {
    const quote = await this.quotation(id);
    if (quote.status !== 'draft') throw new ConflictException('Only a draft quotation can be deleted');
    await this.db.getRepository(Quotation).delete({ id, status: 'draft' });
  }

  // ---- sales orders ----
  async orders(q: ListQuery) {
    const [items, total] = await this.filtered(SalesOrder, q).getManyAndCount();
    return { items, total, page: q.page, limit: q.limit };
  }
  async order(id: number, m: EntityManager = this.db.manager) {
    const found = await m.findOne(SalesOrder, { where: { id }, relations: { items: true } });
    if (!found) throw new NotFoundException('Sales order not found');
    return found;
  }
  private async lockOrder(m: EntityManager, id: number) {
    const locked = await m.findOne(SalesOrder, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!locked) throw new NotFoundException('Sales order not found');
    return this.order(id, m);
  }

  /** Locks the product rows (in id order, to avoid deadlocks) so two orders cannot take the same stock. */
  private async assertStock(m: EntityManager, lines: { productId: number; quantity: number }[]) {
    await m.find(InventoryItem, {
      where: { id: In(lines.map((l) => l.productId)) }, order: { id: 'ASC' }, lock: { mode: 'pessimistic_write' },
    });
    const stock = new Map((await this.products(m)).map((p) => [p.id, p]));
    const short = lines.filter((l) => (stock.get(l.productId)?.available ?? 0) < l.quantity);
    if (short.length) {
      throw new ConflictException(`Not enough stock: ${short.map((l) => `${stock.get(l.productId)?.sku} has ${stock.get(l.productId)?.available ?? 0}, needs ${l.quantity}`).join('; ')}`);
    }
  }

  private async saveOrder(
    m: EntityManager,
    head: { customerId: number; quotationId: number | null; deliveryDate: string | null; description: string | null; createdBy: number },
    lines: PricedLine[],
  ) {
    await this.assertStock(m, lines);
    const saved = await m.save(m.create(SalesOrder, {
      ...head, number: randomUUID(), orderDate: today(), status: 'open', ...totals(lines),
    }));
    await m.update(SalesOrder, saved.id, { number: `SO-${7000 + saved.id}` });
    await m.save(SalesOrderItem, lines.map((l) => ({ ...l, orderId: saved.id })));
    return this.order(saved.id, m);
  }

  // READ COMMITTED so the stock sum sees orders committed while this one waited for the row locks.
  createOrder(dto: OrderDto, userId: number) {
    if (dto.deliveryDate && dto.deliveryDate < today()) throw new BadRequestException('Delivery date cannot be in the past');
    return this.db.transaction('READ COMMITTED', async (m) =>
      this.saveOrder(m, {
        customerId: dto.customerId, quotationId: null, deliveryDate: dto.deliveryDate ?? null,
        description: dto.description ?? null, createdBy: userId,
      }, await this.price(m, dto.customerId, dto.items)));
  }

  /** Approved quotation -> sales order, at the quoted prices. The quotation is kept and marked converted. */
  convert(quotationId: number, userId: number) {
    return this.db.transaction('READ COMMITTED', async (m) => {
      const quote = await this.lockQuotation(m, quotationId);
      if (quote.status !== 'approved') throw new ConflictException('Only an approved quotation can be converted to an order');
      if (quote.validUntil < today()) throw new ConflictException('This quotation has expired');
      await this.customer(m, quote.customerId);
      const lines = quote.items!.map(({ productId, quantity, unitPrice, discountPercent, discountAmount, taxAmount, subTotal }) =>
        ({ productId, quantity, unitPrice, discountPercent, discountAmount, taxAmount, subTotal }));
      const order = await this.saveOrder(m, {
        customerId: quote.customerId, quotationId, deliveryDate: null, description: quote.description, createdBy: userId,
      }, lines);
      await m.update(Quotation, quotationId, { status: 'converted' });
      return order;
    });
  }

  private async rewriteOrder(m: EntityManager, order: SalesOrder, items: LineDto[]) {
    const lines = await this.price(m, order.customerId, items);
    // Remove first, so this order's own quantities do not count against the new ones.
    await m.delete(SalesOrderItem, { orderId: order.id });
    await this.assertStock(m, lines);
    await m.save(SalesOrderItem, lines.map((l) => ({ ...l, orderId: order.id })));
    await m.update(SalesOrder, order.id, totals(lines));
  }

  updateOrder(id: number, dto: OrderPatch) {
    return this.db.transaction('READ COMMITTED', async (m) => {
      const order = await this.lockOrder(m, id);
      if (order.status !== 'open') throw new ConflictException('Only an open order can be changed');
      if (dto.deliveryDate && dto.deliveryDate < order.orderDate) throw new BadRequestException('Delivery date is before the order date');
      const patch = {
        ...(dto.deliveryDate !== undefined && { deliveryDate: dto.deliveryDate }),
        ...(dto.description !== undefined && { description: dto.description }),
      };
      if (Object.keys(patch).length) await m.update(SalesOrder, id, patch);
      if (dto.items) await this.rewriteOrder(m, order, dto.items);
      return this.order(id, m);
    });
  }

  changeOrderItem(id: number, change: { add?: LineDto; itemId?: number; quantity?: number | null }) {
    return this.db.transaction('READ COMMITTED', async (m) => {
      const order = await this.lockOrder(m, id);
      if (order.status !== 'open') throw new ConflictException('Only an open order can be changed');
      await this.rewriteOrder(m, order, applyChange(order.items!, change));
      return this.order(id, m);
    });
  }

  /** Shipping is the one step that takes stock out of Inventory; the row lock makes it happen once. */
  setOrderStatus(id: number, status: OrderStatusDto['status']) {
    return this.db.transaction('READ COMMITTED', async (m) => {
      const order = await this.lockOrder(m, id);
      if (!(NEXT_ORDER[order.status] as readonly string[]).includes(status)) {
        throw new ConflictException(`A ${order.status} order cannot become ${status}`);
      }
      if (status === 'shipped') {
        for (const line of [...order.items!].sort((a, b) => a.productId - b.productId)) {
          const item = await m.findOne(InventoryItem, { where: { id: line.productId }, lock: { mode: 'pessimistic_write' } });
          if (!item || item.quantity < line.quantity) throw new ConflictException(`Not enough stock of ${item?.sku ?? 'a product'} to ship`);
          await m.update(InventoryItem, item.id, { quantity: item.quantity - line.quantity });
          await m.save(m.create(StockTransaction, { itemId: item.id, type: 'out', quantity: line.quantity, note: `Sales order ${order.number}` }));
        }
      }
      await m.update(SalesOrder, id, { status });
      return this.order(id, m);
    });
  }

  // ---- invoices and payments ----
  invoices() {
    return this.db.getRepository(SalesInvoice).find({ relations: { payments: true }, order: { id: 'DESC' }, take: 1000 });
  }
  private async invoice(id: number, m: EntityManager) {
    const found = await m.findOne(SalesInvoice, { where: { id }, relations: { payments: true } });
    if (!found) throw new NotFoundException('Invoice not found');
    return found;
  }
  requestInvoice(orderId: number) {
    return this.db.transaction(async (m) => {
      const order = await this.lockOrder(m, orderId);
      if (order.status !== 'shipped') throw new ConflictException('Only a shipped order can be invoiced');
      if (await m.existsBy(SalesInvoice, { orderId })) throw new ConflictException('This order already has an invoice');
      const saved = await m.save(m.create(SalesInvoice, {
        number: randomUUID(), orderId, customerId: order.customerId, amount: order.totalAmount, requestedOn: today(),
      }));
      await m.update(SalesInvoice, saved.id, { number: `I-${9000 + saved.id}` });
      return this.invoice(saved.id, m);
    });
  }
  private async lockInvoice(m: EntityManager, id: number) {
    const locked = await m.findOne(SalesInvoice, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!locked) throw new NotFoundException('Invoice not found');
    return locked;
  }
  issueInvoice(id: number) {
    return this.db.transaction(async (m) => {
      const invoice = await this.lockInvoice(m, id);
      if (invoice.status !== 'requested') throw new ConflictException('This invoice has already been issued');
      const customer = await m.findOneByOrFail(Customer, { id: invoice.customerId });
      await m.update(SalesInvoice, id, { status: 'issued', issuedOn: today(), dueOn: addDays(today(), customer.paymentTermsDays) });
      return this.invoice(id, m);
    });
  }
  pay(id: number, amount: number) {
    return this.db.transaction(async (m) => {
      const invoice = await this.lockInvoice(m, id);
      if (invoice.status !== 'issued') throw new ConflictException('Only an issued invoice can be paid');
      const due = Math.round((invoice.amount - invoice.paidAmount) * 100);
      const paying = Math.round(amount * 100);
      if (paying > due) throw new BadRequestException('The payment is more than the balance');
      await m.save(m.create(SalesPayment, { invoiceId: id, amount, paidOn: today() }));
      await m.update(SalesInvoice, id, {
        paidAmount: (Math.round(invoice.paidAmount * 100) + paying) / 100,
        status: paying === due ? 'paid' : 'issued',
      });
      return this.invoice(id, m);
    });
  }
}

/** Current lines plus one add / quantity change / removal. */
function applyChange(
  current: { id: number; productId: number; quantity: number }[],
  { add, itemId, quantity }: { add?: LineDto; itemId?: number; quantity?: number | null },
): LineDto[] {
  if (itemId !== undefined && !current.some((l) => l.id === itemId)) throw new NotFoundException('Line not found');
  const lines = current
    .filter((l) => !(l.id === itemId && quantity === null))
    .map((l) => ({ productId: l.productId, quantity: l.id === itemId && quantity ? quantity : l.quantity }));
  if (add) lines.push(add);
  if (!lines.length) throw new BadRequestException('A document needs at least one line');
  return lines;
}
