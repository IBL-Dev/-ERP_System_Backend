import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CategoryDto, CreateItemDto, ListDto, StockDto, TxFilterDto, UpdateItemDto } from './dto/inventory.dto.js';
import { InventoryCategory, InventoryItem, StockTransaction } from './entities/inventory.entity.js';

@Injectable()
export class InventoryService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}
  private get categories() { return this.db.getRepository(InventoryCategory); }
  private get items() { return this.db.getRepository(InventoryItem); }
  private get txs() { return this.db.getRepository(StockTransaction); }

  listCategories() { return this.categories.find({ order: { name: 'ASC' } }); }
  async category(id: number) {
    const found = await this.categories.findOneBy({ id });
    if (!found) throw new NotFoundException('Category not found');
    return found;
  }
  async saveCategory(dto: CategoryDto, id?: number) {
    if (id) await this.category(id);
    const same = await this.categories.findOneBy({ name: dto.name });
    if (same && same.id !== id) throw new ConflictException('Category name already exists');
    return this.categories.save({ id, name: dto.name });
  }
  async removeCategory(id: number) {
    await this.category(id);
    if (await this.items.countBy({ categoryId: id })) throw new ConflictException('Category has items');
    await this.categories.delete(id);
  }

  async listItems(q: ListDto) {
    const qb = this.items.createQueryBuilder('i').leftJoinAndSelect('i.category', 'c');
    if (q.search) qb.andWhere('(i.name LIKE :s OR i.sku LIKE :s OR i.location LIKE :s)', { s: `%${q.search}%` });
    if (q.categoryId) qb.andWhere('i.categoryId = :c', { c: q.categoryId });
    if (q.stock === 'low') qb.andWhere('i.quantity > 0 AND i.quantity <= i.minStock');
    if (q.stock === 'out') qb.andWhere('i.quantity = 0');
    const [items, total] = await qb.orderBy(`i.${q.sort}`, q.order)
      .skip((q.page - 1) * q.limit).take(q.limit).getManyAndCount();
    return { items, total, page: q.page, limit: q.limit };
  }
  async item(id: number) {
    const found = await this.items.findOne({ where: { id }, relations: { category: true } });
    if (!found) throw new NotFoundException('Item not found');
    return found;
  }
  async saveItem(dto: CreateItemDto | UpdateItemDto, id?: number) {
    if (id) await this.item(id);
    if (dto.categoryId !== undefined) await this.category(dto.categoryId);
    if (dto.sku) {
      const same = await this.items.findOneBy({ sku: dto.sku });
      if (same && same.id !== id) throw new ConflictException('SKU already exists');
    }
    if (id) await this.items.update(id, { ...dto });
    else id = (await this.items.save(this.items.create(dto))).id;
    return this.item(id);
  }

  async removeItem(id: number) {
    const item = await this.item(id);
    const [{ used }] = await this.db.query(
      'SELECT (SELECT COUNT(*) FROM supplier_contract_prices WHERE item_id = ?) + (SELECT COUNT(*) FROM supplier_requisitions WHERE item_id = ?) + (SELECT COUNT(*) FROM purchase_order_items WHERE item_id = ?) AS used', [id, id, id]);
    if (Number(used)) throw new ConflictException('Item is used by supplier contracts or purchase orders and cannot be deleted');
    const [{ n }] = await this.db.query('SELECT COUNT(*) AS n FROM goods_receipts WHERE item_id = ?', [id]);
    if (item.quantity > 0 || Number(n) || (await this.txs.countBy({ itemId: id }))) throw new ConflictException('Item has stock or history and cannot be deleted');
    await this.items.delete(id);
  }

  /** Row lock keeps concurrent stock changes from driving quantity below zero. */
  moveStock(dto: StockDto) {
    return this.db.transaction(async (m) => {
      const item = await m.findOne(InventoryItem, { where: { id: dto.itemId }, lock: { mode: 'pessimistic_write' } });
      if (!item) throw new NotFoundException('Item not found');
      const quantity = item.quantity + (dto.type === 'in' ? dto.quantity : -dto.quantity);
      if (quantity < 0) throw new BadRequestException('Not enough stock');
      await m.update(InventoryItem, item.id, { quantity });
      return m.save(m.create(StockTransaction, dto));
    });
  }
  transactions(f: TxFilterDto, take = 100) {
    const qb = this.txs.createQueryBuilder('t').leftJoinAndSelect('t.item', 'i').orderBy('t.id', 'DESC').take(take);
    if (f.itemId) qb.andWhere('t.itemId = :itemId', f);
    if (f.type) qb.andWhere('t.type = :type', f);
    if (f.from) qb.andWhere('t.createdAt >= :from', f);
    if (f.to) qb.andWhere('t.createdAt < DATE_ADD(:to, INTERVAL 1 DAY)', f);
    return qb.getMany();
  }
  async transaction(id: number) {
    const found = await this.txs.findOne({ where: { id }, relations: { item: true } });
    if (!found) throw new NotFoundException('Transaction not found');
    return found;
  }
  async dashboard() {
    const row = await this.items.createQueryBuilder('i')
      .select('COUNT(*)', 'totalItems')
      .addSelect('COALESCE(SUM(i.quantity),0)', 'totalQuantity')
      .addSelect('COALESCE(SUM(i.quantity > 0 AND i.quantity <= i.minStock),0)', 'lowStock')
      .addSelect('COALESCE(SUM(i.quantity = 0),0)', 'outOfStock')
      .getRawOne<Record<string, string>>();
    const totals = Object.fromEntries(Object.entries(row ?? {}).map(([k, v]) => [k, Number(v)]));
    const { inTransit } = (await this.db.query("SELECT COALESCE(SUM(quantity),0) AS inTransit FROM goods_receipts WHERE status <> 'available'"))[0];
    return { ...totals, inTransit: Number(inTransit), recent: await this.transactions({}, 10) };
  }
}
