import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';

@Entity('warehouses')
export class Warehouse {
  @PrimaryGeneratedColumn({ name: 'warehouse_id' }) warehouseId: number;
  @Column({ type: 'varchar', length: 100 }) name: string;
  @Column({ type: 'varchar', length: 255, nullable: true }) address: string | null;
  @Column({ type: 'boolean', name: 'is_active', default: true }) isActive: boolean;
}

@Entity('warehouse_locations')
export class WarehouseLocation {
  @PrimaryGeneratedColumn({ name: 'location_id' }) locationId: number;
  @Column({ name: 'warehouse_id', type: 'int' }) warehouseId: number;
  @ManyToOne(() => Warehouse, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'warehouse_id' })
  warehouse?: Warehouse;
  @Column({ type: 'varchar', name: 'location_type', length: 30 }) locationType: string;
  @Column({ type: 'boolean', name: 'is_active', default: true }) isActive: boolean;
}
