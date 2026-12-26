import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { InventoryItem } from './inventory.entity.js';
import { Warehouse } from './warehouse.entity.js';

@Entity('goods_receipts')
export class GoodsReceipt {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'item_id', type: 'int' }) itemId: number;
  @ManyToOne(() => InventoryItem) @JoinColumn({ name: 'item_id' }) item?: InventoryItem;
  @Column({ name: 'warehouse_id', type: 'int' }) warehouseId: number;
  @ManyToOne(() => Warehouse) @JoinColumn({ name: 'warehouse_id' }) warehouse?: Warehouse;
  @Column({ type: 'int' }) quantity: number;
  @Column({ name: 'unit_cost', type: 'decimal', precision: 12, scale: 2, default: 0 }) unitCost: string;
  @Column({ type: 'varchar', length: 255, nullable: true }) note: string | null;
  @Column({ type: 'varchar', length: 12, default: 'in_transit' }) status: 'in_transit' | 'received' | 'available';
  @Column({ name: 'serial_no', type: 'varchar', length: 80, nullable: true, unique: true }) serialNo: string | null;
  @Column({ name: 'batch_no', type: 'varchar', length: 80, nullable: true }) batchNo: string | null;
  @Column({ name: 'expiry_date', type: 'date', nullable: true }) expiryDate: string | null;
  /** Set when a purchase order created this expected delivery: it is then stocked by confirming the order's goods receipt. */
  @Column({ name: 'po_item_id', type: 'int', nullable: true }) poItemId: number | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
