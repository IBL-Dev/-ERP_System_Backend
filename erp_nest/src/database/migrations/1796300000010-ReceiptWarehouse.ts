import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Receipts now belong to a warehouse. location_id is kept (optional) so old data is not lost. */
export class ReceiptWarehouse1796300000010 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE goods_receipts ADD warehouse_id int NULL');
    await q.query('UPDATE goods_receipts r JOIN warehouse_locations l ON l.location_id = r.location_id SET r.warehouse_id = l.warehouse_id, r.updated_at = r.updated_at');
    await q.query('ALTER TABLE goods_receipts MODIFY warehouse_id int NOT NULL, MODIFY location_id int NULL, ADD CONSTRAINT fk_receipt_warehouse FOREIGN KEY (warehouse_id) REFERENCES warehouses(warehouse_id)');
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE goods_receipts DROP FOREIGN KEY fk_receipt_warehouse, DROP COLUMN warehouse_id');
  }
}
