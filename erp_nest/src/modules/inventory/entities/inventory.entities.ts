
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('inventory_categories')
export class InventoryCategory {
  @PrimaryGeneratedColumn({ type: 'int' })
  id: number;

  @Column({ type: 'varchar', length: 100, unique: true })
  name: string;
}

@Entity('inventory_items')
export class InventoryItem {
  @PrimaryGeneratedColumn({ type: 'int' })
  id: number;

  @Column({ type: 'varchar', length: 50, unique: true })
  sku: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  uom: string;

  @Column({ type: 'varchar', length: 50, default: '' })
  location: string;

  @Column({ type: 'int', default: 0 })
  quantity: number;

  @Column({ name: 'min_stock', type: 'int', default: 0 })
  minStock: number;

  @Column({ name: 'reorder_qty', type: 'int', default: 0 })
  reorderQty: number;

  @Column({ name: 'category_id', type: 'int' })
  categoryId: number;

  @ManyToOne(() => InventoryCategory, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category?: InventoryCategory;
}

@Entity('stock_transactions')
export class StockTransaction {
  @PrimaryGeneratedColumn({ type: 'int' })
  id: number;

  @Column({ name: 'item_id', type: 'int' })
  itemId: number;

  @ManyToOne(() => InventoryItem, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'item_id' })
  item?: InventoryItem;

  @Column({ type: 'varchar', length: 3 })
  type: 'in' | 'out';

  @Column({ type: 'int' })
  quantity: number;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  note: string | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp',
  })
  createdAt: Date;
}
