import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateGoodsReceipts1796300000008 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query("CREATE TABLE goods_receipts (id int AUTO_INCREMENT PRIMARY KEY, item_id int NOT NULL, location_id int NOT NULL, quantity int NOT NULL, unit_cost decimal(12,2) NOT NULL DEFAULT 0, note varchar(255) NULL, status varchar(12) NOT NULL DEFAULT 'in_transit', created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), updated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), FOREIGN KEY (item_id) REFERENCES inventory_items(id), FOREIGN KEY (location_id) REFERENCES warehouse_locations(location_id)) ENGINE=InnoDB");
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP TABLE goods_receipts');
  }
}
