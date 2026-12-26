import type { MigrationInterface, QueryRunner } from 'typeorm';

const id = (name = 'id') => `${name} INT NOT NULL AUTO_INCREMENT PRIMARY KEY`;
const stamps = 'created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)';
const money = (name: string) => `${name} DECIMAL(14,2) NOT NULL DEFAULT 0`;
const fk = (column: string, target: string, key = 'id', onDelete = 'RESTRICT') =>
  `FOREIGN KEY (${column}) REFERENCES ${target}(${key}) ON DELETE ${onDelete}`;
const header = `customer_id INT NOT NULL, ${money('sub_total')}, ${money('discount_amount')}, ${money('tax_amount')}, ${money('total_amount')},
  description VARCHAR(500) NULL, created_by INT NOT NULL, ${stamps}`;
const headerKeys = `${fk('customer_id', 'sales_customers', 'customer_id')}, ${fk('created_by', 'users')}`;
const line = `product_id INT NOT NULL, quantity INT NOT NULL, ${money('unit_price')}, discount_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
  ${money('discount_amount')}, ${money('tax_amount')}, ${money('sub_total')}, ${stamps}, CHECK (quantity > 0), ${fk('product_id', 'inventory_items')}`;

const TABLES: [string, string][] = [
  ['sales_customers', `${id('customer_id')}, customer_code VARCHAR(40) NOT NULL UNIQUE, company_name VARCHAR(150) NOT NULL,
    email VARCHAR(150) NULL UNIQUE, phone VARCHAR(30) NULL, address VARCHAR(255) NULL, tier VARCHAR(10) NOT NULL DEFAULT 'standard',
    account_manager VARCHAR(190) NOT NULL, payment_terms_days INT NOT NULL DEFAULT 30, status VARCHAR(10) NOT NULL DEFAULT 'active',
    ${stamps}, INDEX (status)`],
  ['sales_customer_contacts', `${id('contact_id')}, customer_id INT NOT NULL, contact_name VARCHAR(120) NOT NULL, designation VARCHAR(100) NULL,
    email VARCHAR(150) NULL, phone VARCHAR(30) NULL, is_primary TINYINT NOT NULL DEFAULT 0, ${stamps},
    ${fk('customer_id', 'sales_customers', 'customer_id', 'CASCADE')}`],
  ['sales_communications', `${id()}, customer_id INT NOT NULL, type VARCHAR(10) NOT NULL, summary VARCHAR(500) NOT NULL,
    logged_by VARCHAR(190) NOT NULL, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), ${fk('customer_id', 'sales_customers', 'customer_id')}`],
  ['sales_quotations', `${id()}, quotation_number VARCHAR(40) NOT NULL UNIQUE, quotation_date DATE NOT NULL, valid_until DATE NOT NULL,
    status VARCHAR(10) NOT NULL DEFAULT 'draft', ${header}, INDEX (status), ${headerKeys}`],
  ['sales_quotation_items', `${id()}, quotation_id INT NOT NULL, ${line}, UNIQUE (quotation_id, product_id),
    ${fk('quotation_id', 'sales_quotations', 'id', 'CASCADE')}`],
  ['sales_orders', `${id()}, order_number VARCHAR(40) NOT NULL UNIQUE, quotation_id INT NULL UNIQUE, order_date DATE NOT NULL,
    delivery_date DATE NULL, status VARCHAR(10) NOT NULL DEFAULT 'open', ${header}, INDEX (status),
    ${headerKeys}, ${fk('quotation_id', 'sales_quotations')}`],
  ['sales_order_items', `${id()}, order_id INT NOT NULL, ${line}, UNIQUE (order_id, product_id), ${fk('order_id', 'sales_orders', 'id', 'CASCADE')}`],
  ['sales_price_rules', `${id('price_rule_id')}, rule_name VARCHAR(120) NOT NULL, rule_type VARCHAR(20) NOT NULL, product_id INT NULL,
    customer_id INT NULL, customer_tier VARCHAR(10) NULL, minimum_quantity INT NOT NULL DEFAULT 1, unit_price DECIMAL(14,2) NULL,
    discount_percentage DECIMAL(5,2) NULL, discount_amount DECIMAL(14,2) NULL, start_date DATE NULL, end_date DATE NULL,
    status VARCHAR(10) NOT NULL DEFAULT 'active', ${stamps}, INDEX (status, rule_type),
    ${fk('product_id', 'inventory_items', 'id', 'CASCADE')}, ${fk('customer_id', 'sales_customers', 'customer_id', 'CASCADE')}`],
  ['sales_invoices', `${id()}, invoice_number VARCHAR(40) NOT NULL UNIQUE, order_id INT NOT NULL UNIQUE, customer_id INT NOT NULL,
    ${money('amount')}, requested_on DATE NOT NULL, issued_on DATE NULL, due_on DATE NULL, ${money('paid_amount')},
    status VARCHAR(10) NOT NULL DEFAULT 'requested', ${fk('order_id', 'sales_orders')}, ${fk('customer_id', 'sales_customers', 'customer_id')}`],
  ['sales_payments', `${id()}, invoice_id INT NOT NULL, ${money('amount')}, paid_on DATE NOT NULL, ${fk('invoice_id', 'sales_invoices')}`],
];

export class CreateSalesModule1796300000012 implements MigrationInterface {
  name = 'CreateSalesModule1796300000012';

  async up(q: QueryRunner): Promise<void> {
    for (const [name, body] of TABLES) await q.query(`CREATE TABLE ${name} (${body}) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    // The tier discounts the pricing screen already showed; editable and removable on that screen.
    await q.query(`INSERT INTO sales_price_rules (rule_name, rule_type, customer_tier, discount_percentage) VALUES
      ('Silver tier discount', 'tier_discount', 'silver', 5), ('Gold tier discount', 'tier_discount', 'gold', 10)`);
  }

  async down(q: QueryRunner): Promise<void> {
    for (const [name] of [...TABLES].reverse()) await q.query(`DROP TABLE ${name}`);
  }
}
