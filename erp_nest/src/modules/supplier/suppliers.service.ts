import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Between, DataSource, LessThan, LessThanOrEqual, MoreThanOrEqual, Not, Like } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { isDuplicateEntry } from '../../common/utils/person.js';
import { InventoryItem } from '../inventory/entities/inventory.entity.js';
import { ContactCreate, ContactPatch, ContractCreate, ContractPatch, ListQuery, PerformanceCreate, PerformanceDto, SupplierCreate, SupplierPatch } from './dto/supplier.dto.js';
import { PurchaseOrder, Supplier, SupplierContact, SupplierContract, SupplierContractPrice, SupplierGoodsReceipt, SupplierPerformance, SupplierRequisition } from './entities/supplier.entity.js';
import { addDays, bad, findOr404, lock, paginate, round1, round2, today } from './supplier.utils.js';

const PRICE_TOLERANCE_PCT = 2;
const EXPIRY_WARNING_DAYS = 60;

export interface Delivery {
  id: number; purchaseOrderId: number; supplierId: number; orderedOn: string; promisedOn: string; receivedOn: string;
  orderedQty: number; receivedQty: number; expectedValue: number; invoicedValue: number;
}

@Injectable()
export class SuppliersService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** Turns a unique-key clash into a readable 409. */
  private async unique<T>(message: string, work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (isDuplicateEntry(error)) throw new ConflictException(message);
      throw error;
    }
  }

  // ---------- suppliers ----------
  list(q: ListQuery) {
    const where: Record<string, unknown> = {};
    if (q.status) where.status = q.status;
    if (q.company) where.companyName = Like(`%${q.company}%`);
    if (q.minRating !== undefined) where.rating = MoreThanOrEqual(q.minRating);
    return paginate(this.db.manager, Supplier, q, {
      where,
      searchable: ['companyName', 'firstName', 'lastName', 'email', 'phone', 'category'],
      sortable: ['id', 'companyName', 'rating', 'status', 'createdAt'],
    });
  }
  get(id: number) { return findOr404(this.db.manager, Supplier, id, 'Supplier'); }

  create(dto: SupplierCreate) {
    return this.unique('A supplier with this email already exists', () => this.db.transaction(async (m) => {
      const supplier = await m.save(m.create(Supplier, { ...dto, category: dto.category || 'General' }));
      await m.save(m.create(SupplierContact, { supplierId: supplier.id, ...this.contactOf(supplier), isPrimary: true }));
      return findOr404(m, Supplier, supplier.id, 'Supplier');
    }));
  }

  update(id: number, dto: SupplierPatch) {
    return this.unique('A supplier with this email already exists', () => this.db.transaction(async (m) => {
      await lock(m, Supplier, id, 'Supplier');
      if (Object.keys(dto).length) await m.update(Supplier, id, { ...dto, ...(dto.category === '' ? { category: 'General' } : {}) });
      const supplier = await findOr404(m, Supplier, id, 'Supplier');
      await m.update(SupplierContact, { supplierId: id, isPrimary: true }, this.contactOf(supplier));
      return supplier;
    }));
  }

  private contactOf(s: Supplier) {
    return { contactName: `${s.firstName} ${s.lastName}`, phone: s.phone, email: s.email, designation: s.designation };
  }

  remove(id: number) {
    return this.db.transaction(async (m) => {
      await lock(m, Supplier, id, 'Supplier');
      const uses: [number, string][] = [
        [await m.countBy(SupplierContract, { supplierId: id }), 'contract(s)'],
        [await m.countBy(PurchaseOrder, { supplierId: id }), 'purchase order(s)'],
        [await m.countBy(SupplierGoodsReceipt, { supplierId: id }), 'goods receipt(s)'],
        [await m.countBy(SupplierPerformance, { supplierId: id }), 'performance record(s)'],
        [await m.countBy(SupplierRequisition, { supplierId: id }), 'requisition(s)'],
      ];
      const used = uses.filter(([n]) => n > 0).map(([n, word]) => `${n} ${word}`);
      if (used.length) throw new ConflictException(`This supplier cannot be deleted because it has ${used.join(', ')}. Set it to "On hold" instead.`);
      await m.delete(SupplierContact, { supplierId: id });
      await m.delete(Supplier, id);
    });
  }

  // ---------- contacts ----------
  async contacts(supplierId: number) {
    await this.get(supplierId);
    return this.db.manager.find(SupplierContact, { where: { supplierId }, order: { isPrimary: 'DESC', id: 'ASC' } });
  }
  contact(id: number) { return findOr404(this.db.manager, SupplierContact, id, 'Contact'); }

  addContact({ isPrimary, ...dto }: ContactCreate) {
    return this.db.transaction(async (m) => {
      await lock(m, Supplier, dto.supplierId, 'Supplier');
      const first = !(await m.existsBy(SupplierContact, { supplierId: dto.supplierId }));
      const saved = await m.save(m.create(SupplierContact, { ...dto, isPrimary: false }));
      if (first || isPrimary) await this.makePrimary(m, saved.id);
      return findOr404(m, SupplierContact, saved.id, 'Contact');
    });
  }

  updateContact(id: number, dto: ContactPatch) {
    return this.db.transaction(async (m) => {
      const contact = await lock(m, SupplierContact, id, 'Contact');
      if (Object.keys(dto).length) await m.update(SupplierContact, id, dto);
      if (contact.isPrimary) await this.makePrimary(m, id);
      return findOr404(m, SupplierContact, id, 'Contact');
    });
  }

  setPrimary(id: number) {
    return this.unique('Another supplier already uses this contact email', () => this.db.transaction(async (m) => {
      await this.makePrimary(m, id);
      return findOr404(m, SupplierContact, id, 'Contact');
    }));
  }

  /** The supplier record shows its primary contact, so both change together. */
  private async makePrimary(m: EntityManager, contactId: number) {
    const contact = await findOr404(m, SupplierContact, contactId, 'Contact');
    await lock(m, Supplier, contact.supplierId, 'Supplier');
    await m.update(SupplierContact, { supplierId: contact.supplierId }, { isPrimary: false });
    await m.update(SupplierContact, contactId, { isPrimary: true });
    const [firstName, ...rest] = contact.contactName.split(/\s+/);
    if (await m.existsBy(Supplier, { email: contact.email, id: Not(contact.supplierId) })) throw new ConflictException('Another supplier already uses this contact email');
    await m.update(Supplier, contact.supplierId, {
      firstName, lastName: rest.join(' '), phone: contact.phone, email: contact.email, designation: contact.designation ?? '',
    });
  }

  removeContact(id: number) {
    return this.db.transaction(async (m) => {
      const contact = await lock(m, SupplierContact, id, 'Contact');
      if (contact.isPrimary && (await m.countBy(SupplierContact, { supplierId: contact.supplierId })) > 1) {
        throw new ConflictException('Set another primary contact before deleting this one');
      }
      await m.delete(SupplierContact, id);
    });
  }

  // ---------- contracts ----------
  private view(c: SupplierContract) {
    const now = today();
    const state = c.status === 'terminated' ? 'terminated' : c.endDate < now ? 'expired' : c.endDate <= addDays(now, EXPIRY_WARNING_DAYS) ? 'expiring' : 'active';
    return { ...c, state, prices: (c.prices ?? []).map(({ productId, unitPrice }) => ({ productId, unitPrice })) };
  }

  /** `status`: active (not yet expired), expiring, expired or terminated. `from`/`to` filter the expiry date. */
  async contracts(q: ListQuery) {
    const now = today();
    const where: Record<string, unknown> = {};
    if (q.supplierId) where.supplierId = q.supplierId;
    if (q.from || q.to) where.endDate = Between(q.from ?? '1000-01-01', q.to ?? '9999-12-31');
    if (q.status) {
      const soon = addDays(now, EXPIRY_WARNING_DAYS);
      if (!['active', 'expiring', 'expired', 'terminated'].includes(q.status)) bad('status must be active, expiring, expired or terminated');
      where.status = q.status === 'terminated' ? 'terminated' : 'active';
      if (q.status === 'active') where.endDate = MoreThanOrEqual(now);
      if (q.status === 'expiring') where.endDate = Between(now, soon);
      if (q.status === 'expired') where.endDate = LessThan(now);
    }
    const page = await paginate(this.db.manager, SupplierContract, q, {
      where, relations: { prices: true }, searchable: ['contractNumber', 'title'], sortable: ['id', 'endDate', 'startDate', 'contractValue', 'contractNumber'],
    });
    return { ...page, items: page.items.map((c) => this.view(c)) };
  }
  async contract(id: number, m: EntityManager = this.db.manager) {
    return this.view(await findOr404(m, SupplierContract, id, 'Contract', { relations: { prices: true } }));
  }

  private async checkContract(m: EntityManager, c: Partial<SupplierContract> & { supplierId: number; startDate: string; endDate: string }, selfId?: number) {
    if (c.endDate <= c.startDate) bad('The end date must be after the start date');
    if (c.status === 'terminated') return;
    const clash = await m.findOneBy(SupplierContract, {
      supplierId: c.supplierId, status: 'active', startDate: LessThanOrEqual(c.endDate), endDate: MoreThanOrEqual(c.startDate), ...(selfId ? { id: Not(selfId) } : {}),
    });
    if (clash) throw new ConflictException(`This supplier already has contract ${clash.contractNumber} covering part of this period`);
  }

  createContract(dto: ContractCreate) {
    return this.unique('Contract number is already used', () => this.db.transaction(async (m) => {
      await lock(m, Supplier, dto.supplierId, 'Supplier');
      await this.checkContract(m, dto);
      const saved = await m.save(m.create(SupplierContract, { ...dto, title: dto.title || 'Supply agreement' }));
      return this.contract(saved.id, m);
    }));
  }

  updateContract(id: number, dto: ContractPatch) {
    return this.unique('Contract number is already used', () => this.db.transaction(async (m) => {
      const current = await findOr404(m, SupplierContract, id, 'Contract');
      await lock(m, Supplier, current.supplierId, 'Supplier');
      await this.checkContract(m, { ...current, ...dto }, id);
      if (Object.keys(dto).length) await m.update(SupplierContract, id, { ...dto, ...(dto.title === '' ? { title: 'Supply agreement' } : {}) });
      return this.contract(id, m);
    }));
  }

  removeContract(id: number) {
    return this.db.transaction(async (m) => {
      const c = await lock(m, SupplierContract, id, 'Contract');
      const used = await m.countBy(PurchaseOrder, { supplierId: c.supplierId, status: Not('cancelled'), orderDate: Between(c.startDate, c.endDate) });
      if (used) throw new ConflictException(`This contract cannot be deleted because ${used} purchase order(s) were placed under it`);
      await m.delete(SupplierContract, id);
    });
  }

  setPrice(contractId: number, productId: number, unitPrice: number) {
    return this.db.transaction(async (m) => {
      await lock(m, SupplierContract, contractId, 'Contract');
      if (!(await m.existsBy(InventoryItem, { id: productId }))) throw new NotFoundException('Product not found');
      await m.upsert(SupplierContractPrice, { contractId, productId, unitPrice }, ['contractId', 'productId']);
      return this.contract(contractId, m);
    });
  }

  // ---------- deliveries and performance ----------
  /** What happened on each confirmed goods receipt. Performance figures are worked out from these. */
  async deliveries(supplierId?: number, m: EntityManager = this.db.manager): Promise<Delivery[]> {
    const receipts = await m.find(SupplierGoodsReceipt, {
      where: { status: 'confirmed', ...(supplierId ? { supplierId } : {}) },
      relations: { order: true, items: { orderItem: true } },
      order: { receivedDate: 'DESC', id: 'DESC' },
    });
    return receipts.map((r) => ({
      id: r.id, purchaseOrderId: r.purchaseOrderId, supplierId: r.supplierId,
      orderedOn: r.order!.orderDate, promisedOn: r.order!.expectedDate, receivedOn: r.receivedDate,
      orderedQty: r.items!.reduce((t, l) => t + l.orderedQuantity, 0),
      receivedQty: r.acceptedQuantity,
      expectedValue: round2(r.items!.reduce((t, l) => t + l.acceptedQuantity * l.orderItem!.unitPrice, 0)),
      invoicedValue: r.invoiceAmount,
    }));
  }

  private async figures(m: EntityManager, supplierId: number, dto: PerformanceDto) {
    if (dto.periodEnd < dto.periodStart) bad('The period end cannot be before the period start');
    if (dto.purchaseOrderId && !(await m.existsBy(PurchaseOrder, { id: dto.purchaseOrderId, supplierId }))) bad('The purchase order does not belong to this supplier');
    const own = (await this.deliveries(supplierId, m)).filter((d) =>
      d.receivedOn >= dto.periodStart && d.receivedOn <= dto.periodEnd && (!dto.purchaseOrderId || d.purchaseOrderId === dto.purchaseOrderId));
    if (!own.length) bad('This supplier has no confirmed deliveries in this period, so there is nothing to score');
    const onTime = (own.filter((d) => d.receivedOn <= d.promisedOn).length / own.length) * 100;
    const quality = (own.reduce((t, d) => t + Math.min(d.receivedQty, d.orderedQty), 0) / own.reduce((t, d) => t + d.orderedQty, 0)) * 100;
    const pricing = (own.filter((d) => d.invoicedValue <= d.expectedValue * (1 + PRICE_TOLERANCE_PCT / 100)).length / own.length) * 100;
    const overall = round1((round1(onTime) + round1(quality) + round1(pricing)) / 3);
    return { deliveryPerformance: round1(onTime), qualityPerformance: round1(quality), overallScore: overall, rating: round1(overall / 20) };
  }

  private async checkPeriod(m: EntityManager, supplierId: number, dto: PerformanceDto, selfId?: number) {
    const clash = await m.findOneBy(SupplierPerformance, {
      supplierId, periodStart: LessThanOrEqual(dto.periodEnd), periodEnd: MoreThanOrEqual(dto.periodStart), ...(selfId ? { id: Not(selfId) } : {}),
    });
    if (clash) throw new ConflictException('A performance record already covers part of this period for this supplier');
  }

  /** `from`/`to` filter the evaluation date, `minRating` the rating. */
  performance(q: ListQuery) {
    const where: Record<string, unknown> = {};
    if (q.supplierId) where.supplierId = q.supplierId;
    if (q.minRating !== undefined) where.rating = MoreThanOrEqual(q.minRating);
    if (q.from || q.to) where.evaluationDate = Between(q.from ?? '1000-01-01', q.to ?? '9999-12-31');
    return paginate(this.db.manager, SupplierPerformance, q, { where, sortable: ['id', 'evaluationDate', 'rating', 'periodStart'] });
  }
  evaluation(id: number) { return findOr404(this.db.manager, SupplierPerformance, id, 'Performance record'); }

  async supplierPerformance(supplierId: number) {
    await this.get(supplierId);
    const records = await this.db.manager.find(SupplierPerformance, { where: { supplierId }, order: { evaluationDate: 'DESC', id: 'DESC' } });
    const averageRating = records.length ? round1(records.reduce((t, r) => t + r.rating, 0) / records.length) : null;
    return { supplierId, averageRating, records };
  }

  createPerformance({ supplierId, ...dto }: PerformanceCreate, userId: number) {
    return this.db.transaction(async (m) => {
      await lock(m, Supplier, supplierId, 'Supplier');
      await this.checkPeriod(m, supplierId, dto);
      return m.save(m.create(SupplierPerformance, { ...dto, supplierId, ...(await this.figures(m, supplierId, dto)), evaluationDate: today(), createdBy: userId }));
    });
  }

  updatePerformance(id: number, dto: PerformanceDto) {
    return this.db.transaction(async (m) => {
      const current = await findOr404(m, SupplierPerformance, id, 'Performance record');
      await lock(m, Supplier, current.supplierId, 'Supplier');
      await this.checkPeriod(m, current.supplierId, dto, id);
      const next = { ...dto, purchaseOrderId: dto.purchaseOrderId ?? current.purchaseOrderId ?? undefined };
      await m.update(SupplierPerformance, id, { ...next, ...(await this.figures(m, current.supplierId, next)), evaluationDate: today() });
      return findOr404(m, SupplierPerformance, id, 'Performance record');
    });
  }

  async removePerformance(id: number) {
    await this.evaluation(id);
    await this.db.manager.delete(SupplierPerformance, id);
  }
}
