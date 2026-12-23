import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddReceiptTracking1796300000009 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE goods_receipts ADD serial_no varchar(80) NULL UNIQUE, ADD batch_no varchar(80) NULL, ADD expiry_date date NULL');
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE goods_receipts DROP COLUMN serial_no, DROP COLUMN batch_no, DROP COLUMN expiry_date');
  }
}
