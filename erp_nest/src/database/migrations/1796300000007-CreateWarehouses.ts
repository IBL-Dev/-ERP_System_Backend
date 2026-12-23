import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateWarehouses1796300000007 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query('CREATE TABLE warehouses (warehouse_id int AUTO_INCREMENT PRIMARY KEY, name varchar(100) NOT NULL, address varchar(255) NULL, is_active tinyint NOT NULL DEFAULT 1) ENGINE=InnoDB');
    await q.query('CREATE TABLE warehouse_locations (location_id int AUTO_INCREMENT PRIMARY KEY, warehouse_id int NOT NULL, location_type varchar(30) NOT NULL, is_active tinyint NOT NULL DEFAULT 1, FOREIGN KEY (warehouse_id) REFERENCES warehouses(warehouse_id)) ENGINE=InnoDB');
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP TABLE warehouse_locations');
    await q.query('DROP TABLE warehouses');
  }
}
