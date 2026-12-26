import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Between, DataSource, In, Not } from 'typeorm';
import type { EntityManager } from 'typeorm';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { personRef } from '../../common/utils/person.js';
import { GoodsReceipt } from '../inventory/entities/goods-receipt.entity.js';
import { InventoryItem } from '../inventory/entities/inventory.entity.js';
import { Warehouse } from '../inventory/entities/warehouse.entity.js';
import { makeAvailable } from '../inventory/make-available.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import { User } from '../users/entities/user.entity.js';
import { ListQuery, OrderCreate, OrderLineDto, OrderPatch, ReceiptCreate, ReceiptPatch } from './dto/supplier.dto.js';
import { PurchaseOrder, PurchaseOrderItem, Supplier, SupplierContract, SupplierGoodsReceipt, SupplierGoodsReceiptItem, SupplierPaymentNote, SupplierRequisition } from './entities/supplier.entity.js';
import { addDays, bad, findOr404, lock, paginate, round2, today } from './supplier.utils.js';

/** Requisitions worth more than this can only be approved by a Super Admin. */
const APPROVAL_LIMIT = 5000;
const DEFAULT_TERMS_DAYS = 30;
const PERSON = { profile: true } as const;

@Injectable()
export class PurchasingService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** People who can be recorded as having received goods. */
  async receivers() {
    const users = await this.db.manager.find(User, { where: { isActive: true }, relations: PERSON, order: { id: 'ASC' } });
    return users.map((u) => personRef(u)!);
  }

  products() { return this.db.manager.find(InventoryItem, { order: { sku: 'ASC' } }); }
  warehouses() { return this.db.manager.find(Warehouse, { order: { name: 'ASC' } }); }

  // ---------- requisitions ----------
  private requisitionView = (r: SupplierRequisition, poId: number | null) => {
    const { requester, decider, ...rest } = r;
    return { ...rest, requester: personRef(requester), decider: personRef(decider), purchaseOrderId: poId };
  };

  private async withOrders(rows: SupplierRequisition[], m: EntityManager = this.db.manager) {
    const orders = rows.length ? await m.findBy(PurchaseOrder, { requisitionId: In(rows.map((r) => r.id)), status: Not('cancelled') }) : [];
    return rows.map((r) => this.requisitionView(r, orders.find((o) => o.requisitionId === r.id)?.id ?? null));
  }

  async requisitions(q: ListQuery) {
    const where: Record<string, unknown> = {};
    if (q.status) where.status = q.status;
    if (q.supplierId) where.supplierId = q.supplierId;
    const page = await paginate(this.db.manager, SupplierRequisition, q, {
      where, sortable: ['id', 'createdAt', 'status'], relations: { requester: PERSON, decider: PERSON },
    });
    return { ...page, items: await this.withOrders(page.items) };
  }

  private async requisition(id: number, m: EntityManager = this.db.manager) {
    const row = await findOr404(m, SupplierRequisition, id, 'Requisition', { relations: { requester: PERSON, decider: PERSON } });
    return (await this.withOrders([row], m))[0];
  }

  /** Low-stock reorder: the item's reorder quantity at the cheapest valid contract price. */
  requestReorder(productId: number, userId: number) {
    return this.db.transaction(async (m) => {
      // Locking the item stops two users raising the same requisition at once.
      const item = await lock(m, InventoryItem, productId, 'Product');
      if (await m.existsBy(SupplierRequisition, { productId, status: In(['pending', 'approved']) })) {
        throw new ConflictException('A requisition for this item is already open');
      }
      const contracts = await m.find(SupplierContract, { where: { status: 'active' }, relations: { prices: true, supplier: true } });
      const offer = contracts
        .filter((c) => c.endDate >= today() && c.startDate <= today() && c.supplier!.status === 'active')
        .flatMap((c) => c.prices!.filter((p) => p.productId === productId).map((p) => ({ supplierId: c.supplierId, price: p.unitPrice })))
        .sort((a, b) => a.price - b.price)[0];
      if (!offer) bad('No active supplier has a contract price for this item');
      if (item.reorderQty < 1) bad('Set a reorder quantity for this item in Inventory first');
      const saved = await m.save(m.create(SupplierRequisition, {
        productId, quantity: item.reorderQty, supplierId: offer!.supplierId, unitPrice: offer!.price,
        department: 'inventory', reason: 'Stock at or below safety level', requesterId: null, createdBy: userId,
      }));
      return this.requisition(saved.id, m);
    });
  }

  decide(id: number, decision: 'approved' | 'rejected', user: AuthenticatedUser) {
    return this.db.transaction(async (m) => {
      const r = await lock(m, SupplierRequisition, id, 'Requisition');
      if (r.status !== 'pending') bad('This requisition has already been decided');
      if (r.requesterId === user.id) throw new ForbiddenException('You cannot approve your own request');
      if (r.quantity * r.unitPrice > APPROVAL_LIMIT && user.role !== RoleName.SUPER_ADMIN) {
        throw new ForbiddenException(`Requisitions above ${APPROVAL_LIMIT} need a Super Admin`);
      }
      await m.update(SupplierRequisition, id, { status: decision, decidedBy: user.id });
      return this.requisition(id, m);
    });
  }

  // ---------- purchase orders ----------
  private async orderViews(orders: PurchaseOrder[], m: EntityManager = this.db.manager) {
    const itemIds = orders.flatMap((o) => o.items!.map((i) => i.id));
    const flow = itemIds.length ? await m.findBy(GoodsReceipt, { poItemId: In(itemIds) }) : [];
    const notes = orders.length ? await m.findBy(SupplierPaymentNote, { purchaseOrderId: In(orders.map((o) => o.id)) }) : [];
    return orders.map((o) => {
      const items = [...o.items!].sort((a, b) => a.id - b.id);
      return {
        ...o,
        items,
        goodsFlow: flow.filter((f) => items.some((i) => i.id === f.poItemId)).map((f) => ({ id: f.id, poItemId: f.poItemId, status: f.status })),
        paymentNoteId: notes.find((n) => n.purchaseOrderId === o.id)?.id ?? null,
      };
    });
  }

  async orders(q: ListQuery) {
    const where: Record<string, unknown> = {};
    if (q.status) where.status = q.status;
    if (q.supplierId) where.supplierId = q.supplierId;
    if (q.from || q.to) where.orderDate = Between(q.from ?? '1000-01-01', q.to ?? '9999-12-31');
    const page = await paginate(this.db.manager, PurchaseOrder, q, {
      where, relations: { items: true }, searchable: ['poNumber'], sortable: ['id', 'orderDate', 'expectedDate', 'totalAmount', 'status'],
    });
    return { ...page, items: await this.orderViews(page.items) };
  }
  async order(id: number, m: EntityManager = this.db.manager) {
    const order = await findOr404(m, PurchaseOrder, id, 'Purchase order', { relations: { items: true } });
    return (await this.orderViews([order], m))[0];
  }

  /** The contract an order is priced from, or a 400 saying why there is none. */
  private async pricing(m: EntityManager, supplierId: number) {
    const supplier = await findOr404(m, Supplier, supplierId, 'Supplier');
    if (supplier.status !== 'active') bad('This supplier is on hold');
    const contracts = await m.find(SupplierContract, { where: { supplierId, status: 'active' }, relations: { prices: true }, order: { endDate: 'DESC' } });
    const contract = contracts.find((c) => c.endDate >= today() && c.startDate <= today());
    if (!contract) bad('This supplier has no valid contract');
    const prices = new Map(contract!.prices!.map((p) => [p.productId, p.unitPrice]));
    const priceOf = (productId: number) => prices.get(productId) ?? bad(`Product ${productId} is not on the supplier's contract`);
    return { supplier, priceOf };
  }

  private checkDates(orderDate: string, expectedDate: string) {
    if (orderDate > today()) bad('The order date cannot be in the future');
    if (expectedDate < orderDate) bad('The expected delivery date cannot be before the order date');
  }

  private line(orderId: number, productId: number, quantity: number, unitPrice: number) {
    return { purchaseOrderId: orderId, productId, quantity, unitPrice, subTotal: round2(quantity * unitPrice) };
  }

  /** The total always comes from the items; the client never sends it. */
  private async recalculate(m: EntityManager, orderId: number) {
    const items = await m.findBy(PurchaseOrderItem, { purchaseOrderId: orderId });
    await m.update(PurchaseOrder, orderId, { totalAmount: round2(items.reduce((t, i) => t + i.subTotal, 0)) });
  }

  createOrder(dto: OrderCreate, userId: number) {
    return this.db.transaction(async (m) => {
      const { supplier, priceOf } = await this.pricing(m, dto.supplierId);
      const merged = new Map<number, number>();
      for (const l of dto.items) merged.set(l.productId, (merged.get(l.productId) ?? 0) + l.quantity);
      const orderDate = dto.orderDate ?? today();
      const expectedDate = dto.expectedDate ?? addDays(orderDate, supplier.leadTimeDays);
      this.checkDates(orderDate, expectedDate);

      if (dto.requisitionId) {
        const r = await lock(m, SupplierRequisition, dto.requisitionId, 'Requisition');
        if (r.status !== 'approved') bad('Only an approved requisition can be ordered');
        if (r.supplierId !== dto.supplierId || !merged.has(r.productId)) bad('The order does not match the requisition');
        await m.update(SupplierRequisition, r.id, { status: 'ordered' });
      }

      // A temporary unique number first: the real one is built from the generated id.
      const order = await m.save(m.create(PurchaseOrder, {
        poNumber: `TMP-${Date.now()}-${userId}`.slice(0, 30), supplierId: dto.supplierId, orderDate, expectedDate,
        status: 'draft', totalAmount: 0, requisitionId: dto.requisitionId ?? null, createdBy: userId,
      }));
      await m.update(PurchaseOrder, order.id, { poNumber: `PO-${4500 + order.id}` });
      for (const [productId, quantity] of merged) {
        await m.save(m.create(PurchaseOrderItem, this.line(order.id, productId, quantity, priceOf(productId))));
      }
      await this.recalculate(m, order.id);
      if (!dto.draft) await this.issueLocked(m, order.id);
      return this.order(order.id, m);
    });
  }

  private async draft(m: EntityManager, id: number) {
    const order = await lock(m, PurchaseOrder, id, 'Purchase order');
    if (order.status !== 'draft') bad('Only draft orders can be changed');
    return order;
  }

  updateOrder(id: number, dto: OrderPatch) {
    return this.db.transaction(async (m) => {
      await this.draft(m, id);
      this.checkDates(dto.orderDate, dto.expectedDate);
      await m.update(PurchaseOrder, id, dto);
      return this.order(id, m);
    });
  }

  async items(orderId: number) {
    return (await this.order(orderId)).items;
  }

  addItem(orderId: number, dto: OrderLineDto) {
    return this.db.transaction(async (m) => {
      const order = await this.draft(m, orderId);
      const price = (await this.pricing(m, order.supplierId)).priceOf(dto.productId);
      const existing = await m.findOneBy(PurchaseOrderItem, { purchaseOrderId: orderId, productId: dto.productId });
      const quantity = (existing?.quantity ?? 0) + dto.quantity;
      await m.save(m.create(PurchaseOrderItem, { id: existing?.id, ...this.line(orderId, dto.productId, quantity, price) }));
      await this.recalculate(m, orderId);
      return this.order(orderId, m);
    });
  }

  changeItem(orderId: number, itemId: number, quantity: number | null) {
    return this.db.transaction(async (m) => {
      await this.draft(m, orderId);
      const item = await m.findOneBy(PurchaseOrderItem, { id: itemId, purchaseOrderId: orderId });
      if (!item) throw new NotFoundException('Order item not found');
      if (quantity === null) await m.delete(PurchaseOrderItem, itemId);
      else await m.update(PurchaseOrderItem, itemId, { quantity, subTotal: round2(quantity * item.unitPrice) });
      await this.recalculate(m, orderId);
      return this.order(orderId, m);
    });
  }

  /** Prices are taken from the contract again, and Inventory is told to expect the goods. */
  private async issueLocked(m: EntityManager, id: number) {
    const order = await this.draft(m, id);
    const items = await m.findBy(PurchaseOrderItem, { purchaseOrderId: id });
    if (!items.length) bad('Add at least one item before issuing the order');
    const { priceOf } = await this.pricing(m, order.supplierId);
    // The warehouse is provisional: the goods receipt records where the goods really arrived.
    const warehouse = await m.findOne(Warehouse, { where: { isActive: true }, order: { warehouseId: 'ASC' } });
    if (!warehouse) bad('Create an active warehouse in Inventory before issuing purchase orders');
    for (const item of items) {
      const unitPrice = priceOf(item.productId);
      await m.update(PurchaseOrderItem, item.id, { unitPrice, subTotal: round2(item.quantity * unitPrice) });
      await m.save(m.create(GoodsReceipt, {
        itemId: item.productId, warehouseId: warehouse!.warehouseId, quantity: item.quantity, unitCost: String(unitPrice),
        status: 'in_transit', note: order.poNumber, poItemId: item.id,
      }));
    }
    await this.recalculate(m, id);
    await m.update(PurchaseOrder, id, { status: 'issued' });
  }

  setStatus(id: number, status: 'issued' | 'cancelled') {
    return this.db.transaction(async (m) => {
      if (status === 'issued') await this.issueLocked(m, id);
      else await this.cancelLocked(m, id);
      return this.order(id, m);
    });
  }

  private async cancelLocked(m: EntityManager, id: number) {
    const order = await lock(m, PurchaseOrder, id, 'Purchase order');
    if (order.status !== 'draft' && order.status !== 'issued') bad('Only draft or issued orders can be cancelled');
    if (await m.existsBy(SupplierGoodsReceipt, { purchaseOrderId: id, status: Not('voided') })) bad('A goods receipt exists for this order. Void it instead of cancelling.');
    const items = await m.findBy(PurchaseOrderItem, { purchaseOrderId: id });
    const flow = items.length ? await m.find(GoodsReceipt, { where: { poItemId: In(items.map((i) => i.id)) }, lock: { mode: 'pessimistic_write' } }) : [];
    if (flow.some((f) => f.status !== 'in_transit')) bad('Goods for this order have already arrived, so it cannot be cancelled');
    if (flow.length) await m.delete(GoodsReceipt, flow.map((f) => f.id));
    await m.update(PurchaseOrder, id, { status: 'cancelled' });
    if (order.requisitionId) await m.update(SupplierRequisition, order.requisitionId, { status: 'approved' });
  }

  // ---------- goods receipts ----------
  async receipts(q: ListQuery) {
    const where: Record<string, unknown> = {};
    if (q.status) where.status = q.status;
    if (q.supplierId) where.supplierId = q.supplierId;
    if (q.from || q.to) where.receivedDate = Between(q.from ?? '1000-01-01', q.to ?? '9999-12-31');
    return paginate(this.db.manager, SupplierGoodsReceipt, q, {
      where, relations: { items: true }, searchable: ['grnNumber'], sortable: ['id', 'receivedDate', 'status', 'invoiceAmount'],
    });
  }
  receipt(id: number, m: EntityManager = this.db.manager) {
    return findOr404(m, SupplierGoodsReceipt, id, 'Goods receipt', { relations: { items: true } });
  }
  async receiptsForOrder(orderId: number) {
    await this.order(orderId);
    return this.db.manager.find(SupplierGoodsReceipt, { where: { purchaseOrderId: orderId }, relations: { items: true }, order: { id: 'DESC' } });
  }

  /** The order must be issued and every line received by the warehouse. Returns the order lines. */
  private async receivable(m: EntityManager, orderId: number) {
    const order = await lock(m, PurchaseOrder, orderId, 'Purchase order');
    if (order.status !== 'issued') bad('Goods can only be received against an issued order');
    const items = await m.find(PurchaseOrderItem, { where: { purchaseOrderId: orderId }, order: { id: 'ASC' } });
    const flow = await m.find(GoodsReceipt, { where: { poItemId: In(items.map((i) => i.id)) }, lock: { mode: 'pessimistic_write' } });
    if (flow.length !== items.length || flow.some((f) => f.status !== 'received')) bad('The goods for this order have not arrived in the warehouse');
    return { order, items, flow };
  }

  private async lines(m: EntityManager, dto: ReceiptPatch, items: PurchaseOrderItem[], orderDate: string) {
    if (dto.receivedDate > today()) bad('The received date cannot be in the future');
    if (dto.receivedDate < orderDate) bad('The goods cannot be received before the order date');
    if (!(await m.findOneBy(Warehouse, { warehouseId: dto.warehouseId }))?.isActive) bad('Choose an active warehouse');
    if (!(await m.existsBy(User, { id: dto.receivedBy, isActive: true }))) bad('Choose who received the goods');

    const ordered = items.reduce((t, i) => t + i.quantity, 0);
    let given = dto.items;
    if (!given) {
      const total = dto.acceptedQuantity;
      if (total === undefined || total > ordered) bad(`Accepted units must be a whole number from 0 to ${ordered}`);
      // A single total can only be split between lines when there is nothing to guess.
      if (items.length > 1 && total !== 0 && total !== ordered) bad('Enter the accepted quantity for each item');
      given = items.map((i) => ({ purchaseOrderItemId: i.id, acceptedQuantity: items.length === 1 ? total! : total === 0 ? 0 : i.quantity }));
    }
    const byId = new Map(given.map((l) => [l.purchaseOrderItemId, l]));
    if (byId.size !== given.length || byId.size !== items.length || items.some((i) => !byId.has(i.id))) bad('Give each order item exactly once');
    return items.map((item) => {
      const { acceptedQuantity, receivedQuantity = acceptedQuantity } = byId.get(item.id)!;
      if (receivedQuantity > item.quantity) bad('You cannot receive more than was ordered');
      if (acceptedQuantity > receivedQuantity) bad('Accepted quantity cannot exceed received quantity');
      return {
        purchaseOrderItemId: item.id, productId: item.productId, orderedQuantity: item.quantity,
        receivedQuantity, acceptedQuantity, rejectedQuantity: receivedQuantity - acceptedQuantity,
      };
    });
  }

  private header(dto: ReceiptPatch, lines: { acceptedQuantity: number }[]) {
    return {
      warehouseId: dto.warehouseId, receivedDate: dto.receivedDate, receivedBy: dto.receivedBy,
      invoiceAmount: dto.invoiceAmount, acceptedQuantity: lines.reduce((t, l) => t + l.acceptedQuantity, 0),
    };
  }

  createReceipt(dto: ReceiptCreate, userId: number) {
    return this.db.transaction(async (m) => {
      const { order, items } = await this.receivable(m, dto.purchaseOrderId);
      const existing = await m.findOneBy(SupplierGoodsReceipt, { purchaseOrderId: order.id, status: Not('voided') });
      if (existing) throw new ConflictException(`${existing.grnNumber} already exists for this order`);
      const lines = await this.lines(m, dto, items, order.orderDate);
      const saved = await m.save(m.create(SupplierGoodsReceipt, {
        grnNumber: `TMP-${order.id}-${Date.now()}`.slice(0, 30), purchaseOrderId: order.id, supplierId: order.supplierId,
        status: 'pending', createdBy: userId, ...this.header(dto, lines),
      }));
      await m.update(SupplierGoodsReceipt, saved.id, { grnNumber: `GRN-${6000 + saved.id}` });
      await m.insert(SupplierGoodsReceiptItem, lines.map((l) => ({ ...l, goodsReceiptId: saved.id })));
      return this.receipt(saved.id, m);
    });
  }

  private async pending(m: EntityManager, id: number) {
    const receipt = await lock(m, SupplierGoodsReceipt, id, 'Goods receipt');
    if (receipt.status !== 'pending') bad('This receipt has already been confirmed or voided');
    return receipt;
  }

  updateReceipt(id: number, dto: ReceiptPatch) {
    return this.db.transaction(async (m) => {
      const receipt = await this.pending(m, id);
      const { order, items } = await this.receivable(m, receipt.purchaseOrderId);
      const lines = await this.lines(m, dto, items, order.orderDate);
      await m.update(SupplierGoodsReceipt, id, this.header(dto, lines));
      await m.delete(SupplierGoodsReceiptItem, { goodsReceiptId: id });
      await m.insert(SupplierGoodsReceiptItem, lines.map((l) => ({ ...l, goodsReceiptId: id })));
      return this.receipt(id, m);
    });
  }

  voidReceipt(id: number, reason: string) {
    return this.db.transaction(async (m) => {
      await this.pending(m, id);
      await m.update(SupplierGoodsReceipt, id, { status: 'voided', voidReason: reason });
      return this.receipt(id, m);
    });
  }

  /**
   * One transaction: accepted units go into Inventory stock, the order is marked received and Finance
   * gets a payment note. The locked status check makes a second confirmation fail, so stock is added once.
   */
  confirmReceipt(id: number) {
    return this.db.transaction(async (m) => {
      const receipt = await this.pending(m, id);
      const { order, flow } = await this.receivable(m, receipt.purchaseOrderId);
      const lines = await m.findBy(SupplierGoodsReceiptItem, { goodsReceiptId: id });
      for (const line of lines) {
        const delivery = flow.find((f) => f.poItemId === line.purchaseOrderItemId)!;
        if (line.acceptedQuantity === 0) {
          await m.delete(GoodsReceipt, delivery.id);
          continue;
        }
        delivery.quantity = line.acceptedQuantity;
        delivery.warehouseId = receipt.warehouseId;
        await makeAvailable(m, delivery, `${receipt.grnNumber} (${order.poNumber})`);
      }
      await m.update(SupplierGoodsReceipt, id, { status: 'confirmed' });
      await m.update(PurchaseOrder, order.id, { status: 'received' });
      const contract = await m.findOne(SupplierContract, { where: { supplierId: order.supplierId }, order: { endDate: 'DESC' } });
      const sentOn = today();
      await m.save(m.create(SupplierPaymentNote, {
        purchaseOrderId: order.id, supplierId: order.supplierId, goodsReceiptId: id, amount: receipt.invoiceAmount,
        sentOn, dueOn: addDays(sentOn, contract?.paymentTermsDays ?? DEFAULT_TERMS_DAYS), paidOn: null, status: 'sent',
      }));
      return this.receipt(id, m);
    });
  }

  // ---------- payment notes ----------
  paymentNotes(q: ListQuery) {
    const where: Record<string, unknown> = {};
    if (q.status) where.status = q.status;
    if (q.supplierId) where.supplierId = q.supplierId;
    return paginate(this.db.manager, SupplierPaymentNote, q, { where, sortable: ['id', 'dueOn', 'sentOn', 'amount'] });
  }

  payNote(id: number) {
    return this.db.transaction(async (m) => {
      const note = await lock(m, SupplierPaymentNote, id, 'Payment note');
      if (note.status === 'paid') bad('This payment note is already paid');
      await m.update(SupplierPaymentNote, id, { status: 'paid', paidOn: today() });
      await m.update(PurchaseOrder, { id: note.purchaseOrderId, status: 'received' }, { status: 'closed' });
      return findOr404(m, SupplierPaymentNote, id, 'Payment note');
    });
  }
}
