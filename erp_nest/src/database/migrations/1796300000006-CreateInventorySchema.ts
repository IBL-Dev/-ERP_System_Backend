import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateInventorySchema1796300000006 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query('CREATE TABLE inventory_categories (id int AUTO_INCREMENT PRIMARY KEY, name varchar(100) NOT NULL UNIQUE) ENGINE=InnoDB');
    await q.query("CREATE TABLE inventory_items (id int AUTO_INCREMENT PRIMARY KEY, sku varchar(50) NOT NULL UNIQUE, name varchar(150) NOT NULL, uom varchar(20) NOT NULL, location varchar(50) NOT NULL DEFAULT '', quantity int NOT NULL DEFAULT 0, min_stock int NOT NULL DEFAULT 0, reorder_qty int NOT NULL DEFAULT 0, category_id int NOT NULL, FOREIGN KEY (category_id) REFERENCES inventory_categories(id)) ENGINE=InnoDB");
    await q.query('CREATE TABLE stock_transactions (id int AUTO_INCREMENT PRIMARY KEY, item_id int NOT NULL, type varchar(3) NOT NULL, quantity int NOT NULL, note varchar(255) NULL, created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), FOREIGN KEY (item_id) REFERENCES inventory_items(id)) ENGINE=InnoDB');
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP TABLE stock_transactions');
    await q.query('DROP TABLE inventory_items');
    await q.query('DROP TABLE inventory_categories');
  }
}
