import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { InventoryItem } from '../inventory/entities/inventory.entity.js';
import type { ListQuery, PriceRuleDto, PriceRulePatch } from './dto/sales.dto.js';
import { Customer, PriceRule } from './entities/sales.entities.js';
import { inWindow } from './pricing.js';

@Injectable()
export class PriceRulesService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}
  private get repo() { return this.db.getRepository(PriceRule); }

  async list(q: ListQuery) {
    const qb = this.repo.createQueryBuilder('r');
    if (q.search) qb.andWhere('r.ruleName LIKE :s', { s: `%${q.search}%` });
    if (q.status) qb.andWhere('r.status = :status', { status: q.status });
    if (q.productId) qb.andWhere('r.productId = :productId', { productId: q.productId });
    if (q.customerId) qb.andWhere('r.customerId = :customerId', { customerId: q.customerId });
    if (q.date) qb.andWhere('(r.startDate IS NULL OR r.startDate <= :date) AND (r.endDate IS NULL OR r.endDate >= :date)', { date: q.date });
    const [items, total] = await qb.orderBy(q.sort === 'ruleName' ? 'r.ruleName' : 'r.id', q.order)
      .skip((q.page - 1) * q.limit).take(q.limit).getManyAndCount();
    return { items, total, page: q.page, limit: q.limit };
  }

  /** Active rules that could apply to this product and customer on a date. */
  async applicable(q: ListQuery) {
    const day = q.date ?? new Date().toLocaleDateString('en-CA');
    const customer = q.customerId ? await this.db.getRepository(Customer).findOneBy({ id: q.customerId }) : null;
    return (await this.repo.findBy({ status: 'active' })).filter((r) =>
      inWindow(r, day) &&
      (r.productId === null || r.productId === q.productId) &&
      (r.customerId === null || r.customerId === q.customerId) &&
      (r.customerTier === null || r.customerTier === customer?.tier));
  }

  async get(id: number) {
    const found = await this.repo.findOneBy({ id });
    if (!found) throw new NotFoundException('Price rule not found');
    return found;
  }

  /** Checks the whole rule as it will be stored, including clashes with other active rules. */
  private async validate(r: Partial<PriceRule>) {
    if (r.startDate && r.endDate && r.endDate < r.startDate) throw new BadRequestException('End date is before start date');
    const has = (v: unknown) => v !== null && v !== undefined;
    if (r.ruleType === 'quantity_price') {
      if (!has(r.productId) || !has(r.unitPrice)) throw new BadRequestException('A quantity price needs a product and a unit price');
      if (has(r.discountPercentage) || has(r.discountAmount) || has(r.customerTier)) throw new BadRequestException('A quantity price cannot carry a discount or tier');
    } else {
      if (has(r.unitPrice)) throw new BadRequestException('Only a quantity price has a unit price');
      if (has(r.discountPercentage) === has(r.discountAmount)) throw new BadRequestException('Give either a discount percentage or a discount amount');
      if (r.ruleType === 'tier_discount' && !has(r.customerTier)) throw new BadRequestException('A tier discount needs a customer tier');
    }
    if (has(r.productId) && !(await this.db.getRepository(InventoryItem).existsBy({ id: r.productId! }))) throw new BadRequestException('Product not found');
    if (has(r.customerId) && !(await this.db.getRepository(Customer).existsBy({ id: r.customerId! }))) throw new BadRequestException('Customer not found');
    if (r.status === 'inactive') return;
    const clash = (await this.repo.findBy({ status: 'active', ruleType: r.ruleType })).some((o) =>
      o.id !== r.id &&
      o.productId === (r.productId ?? null) &&
      o.customerId === (r.customerId ?? null) &&
      o.customerTier === (r.customerTier ?? null) &&
      o.minimumQuantity === (r.minimumQuantity ?? 1) &&
      (!o.startDate || !r.endDate || o.startDate <= r.endDate) &&
      (!r.startDate || !o.endDate || r.startDate <= o.endDate));
    if (clash) throw new ConflictException('An active rule already covers the same product, customer, tier, quantity and dates');
  }

  async create(dto: PriceRuleDto) {
    await this.validate(dto as Partial<PriceRule>);
    return this.repo.save(this.repo.create(dto as Partial<PriceRule>));
  }
  async update(id: number, dto: PriceRulePatch) {
    // The validated DTO holds `undefined` for omitted fields; those must not overwrite stored values.
    const sent = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined));
    const merged = { ...(await this.get(id)), ...sent } as PriceRule;
    await this.validate(merged);
    return this.repo.save(merged);
  }
  /** Saved quotations and orders keep their own prices, so deleting a rule is safe. */
  async remove(id: number) {
    await this.get(id);
    await this.repo.delete(id);
  }
}
