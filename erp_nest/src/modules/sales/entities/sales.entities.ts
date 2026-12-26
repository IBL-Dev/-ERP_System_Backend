import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { decimalTransformer } from '../../../common/utils/decimal.transformer.js';

const money = { type: 'decimal' as const, precision: 14, scale: 2, default: 0, transformer: decimalTransformer };

@Entity('sales_customers')
export class Customer {
  @PrimaryGeneratedColumn({ name: 'customer_id' }) id: number;
  @Column({ name: 'customer_code', type: 'varchar', length: 40, unique: true }) customerCode: string;
  @Column({ name: 'company_name', type: 'varchar', length: 150 }) companyName: string;
  @Column({ type: 'varchar', length: 150, nullable: true, unique: true }) email: string | null;
  @Column({ type: 'varchar', length: 30, nullable: true }) phone: string | null;
  @Column({ type: 'varchar', length: 255, nullable: true }) address: string | null;
  @Column({ type: 'varchar', length: 10, default: 'standard' }) tier: 'standard' | 'silver' | 'gold';
  @Column({ name: 'account_manager', type: 'varchar', length: 190 }) accountManager: string;
  @Column({ name: 'payment_terms_days', type: 'int', default: 30 }) paymentTermsDays: number;
  @Column({ type: 'varchar', length: 10, default: 'active' }) status: 'active' | 'inactive';
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
  @OneToMany(() => CustomerContact, (c) => c.customer) contacts?: CustomerContact[];
}

@Entity('sales_customer_contacts')
export class CustomerContact {
  @PrimaryGeneratedColumn({ name: 'contact_id' }) id: number;
  @Column({ name: 'customer_id', type: 'int' }) customerId: number;
  @ManyToOne(() => Customer, (c) => c.contacts, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'customer_id' }) customer?: Customer;
  @Column({ name: 'contact_name', type: 'varchar', length: 120 }) contactName: string;
  @Column({ type: 'varchar', length: 100, nullable: true }) designation: string | null;
  @Column({ type: 'varchar', length: 150, nullable: true }) email: string | null;
  @Column({ type: 'varchar', length: 30, nullable: true }) phone: string | null;
  @Column({ name: 'is_primary', type: 'boolean', default: false }) isPrimary: boolean;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}

@Entity('sales_communications')
export class Communication {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'customer_id', type: 'int' }) customerId: number;
  @Column({ type: 'varchar', length: 10 }) type: string;
  @Column({ type: 'varchar', length: 500 }) summary: string;
  @Column({ name: 'logged_by', type: 'varchar', length: 190 }) loggedBy: string;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}

/** Columns shared by quotation and sales order lines. */
export abstract class LineColumns {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'product_id', type: 'int' }) productId: number;
  @Column({ type: 'int' }) quantity: number;
  @Column({ name: 'unit_price', ...money }) unitPrice: number;
  @Column({ name: 'discount_percent', type: 'decimal', precision: 5, scale: 2, default: 0, transformer: decimalTransformer }) discountPercent: number;
  @Column({ name: 'discount_amount', ...money }) discountAmount: number;
  @Column({ name: 'tax_amount', ...money }) taxAmount: number;
  @Column({ name: 'sub_total', ...money }) subTotal: number;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}

export abstract class DocumentColumns {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'customer_id', type: 'int' }) customerId: number;
  @Column({ name: 'sub_total', ...money }) subTotal: number;
  @Column({ name: 'discount_amount', ...money }) discountAmount: number;
  @Column({ name: 'tax_amount', ...money }) taxAmount: number;
  @Column({ name: 'total_amount', ...money }) totalAmount: number;
  @Column({ type: 'varchar', length: 500, nullable: true }) description: string | null;
  @Column({ name: 'created_by', type: 'int' }) createdBy: number;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}

@Entity('sales_quotations')
export class Quotation extends DocumentColumns {
  @Column({ name: 'quotation_number', type: 'varchar', length: 40, unique: true }) number: string;
  @Column({ name: 'quotation_date', type: 'date' }) quotationDate: string;
  @Column({ name: 'valid_until', type: 'date' }) validUntil: string;
  @Column({ type: 'varchar', length: 10, default: 'draft' }) status: 'draft' | 'sent' | 'approved' | 'rejected' | 'converted';
  @OneToMany(() => QuotationItem, (i) => i.quotation) items?: QuotationItem[];
}

@Entity('sales_quotation_items')
export class QuotationItem extends LineColumns {
  @Column({ name: 'quotation_id', type: 'int' }) quotationId: number;
  @ManyToOne(() => Quotation, (q) => q.items, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'quotation_id' }) quotation?: Quotation;
}

@Entity('sales_orders')
export class SalesOrder extends DocumentColumns {
  @Column({ name: 'order_number', type: 'varchar', length: 40, unique: true }) number: string;
  @Column({ name: 'quotation_id', type: 'int', nullable: true, unique: true }) quotationId: number | null;
  @Column({ name: 'order_date', type: 'date' }) orderDate: string;
  @Column({ name: 'delivery_date', type: 'date', nullable: true }) deliveryDate: string | null;
  @Column({ type: 'varchar', length: 10, default: 'open' }) status: 'open' | 'picked' | 'packed' | 'shipped' | 'cancelled';
  @OneToMany(() => SalesOrderItem, (i) => i.order) items?: SalesOrderItem[];
}

@Entity('sales_order_items')
export class SalesOrderItem extends LineColumns {
  @Column({ name: 'order_id', type: 'int' }) orderId: number;
  @ManyToOne(() => SalesOrder, (o) => o.items, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'order_id' }) order?: SalesOrder;
}

@Entity('sales_price_rules')
export class PriceRule {
  @PrimaryGeneratedColumn({ name: 'price_rule_id' }) id: number;
  @Column({ name: 'rule_name', type: 'varchar', length: 120 }) ruleName: string;
  @Column({ name: 'rule_type', type: 'varchar', length: 20 }) ruleType: 'quantity_price' | 'tier_discount' | 'discount';
  @Column({ name: 'product_id', type: 'int', nullable: true }) productId: number | null;
  @Column({ name: 'customer_id', type: 'int', nullable: true }) customerId: number | null;
  @Column({ name: 'customer_tier', type: 'varchar', length: 10, nullable: true }) customerTier: string | null;
  @Column({ name: 'minimum_quantity', type: 'int', default: 1 }) minimumQuantity: number;
  @Column({ name: 'unit_price', ...money, nullable: true, default: null }) unitPrice: number | null;
  @Column({ name: 'discount_percentage', type: 'decimal', precision: 5, scale: 2, nullable: true, transformer: decimalTransformer }) discountPercentage: number | null;
  @Column({ name: 'discount_amount', ...money, nullable: true, default: null }) discountAmount: number | null;
  @Column({ name: 'start_date', type: 'date', nullable: true }) startDate: string | null;
  @Column({ name: 'end_date', type: 'date', nullable: true }) endDate: string | null;
  @Column({ type: 'varchar', length: 10, default: 'active' }) status: 'active' | 'inactive';
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}

@Entity('sales_invoices')
export class SalesInvoice {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'invoice_number', type: 'varchar', length: 40, unique: true }) number: string;
  @Column({ name: 'order_id', type: 'int', unique: true }) orderId: number;
  @Column({ name: 'customer_id', type: 'int' }) customerId: number;
  @Column({ ...money }) amount: number;
  @Column({ name: 'requested_on', type: 'date' }) requestedOn: string;
  @Column({ name: 'issued_on', type: 'date', nullable: true }) issuedOn: string | null;
  @Column({ name: 'due_on', type: 'date', nullable: true }) dueOn: string | null;
  @Column({ name: 'paid_amount', ...money }) paidAmount: number;
  @Column({ type: 'varchar', length: 10, default: 'requested' }) status: 'requested' | 'issued' | 'paid';
  @OneToMany(() => SalesPayment, (p) => p.invoice) payments?: SalesPayment[];
}

@Entity('sales_payments')
export class SalesPayment {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'invoice_id', type: 'int' }) invoiceId: number;
  @ManyToOne(() => SalesInvoice, (i) => i.payments, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'invoice_id' }) invoice?: SalesInvoice;
  @Column({ ...money }) amount: number;
  @Column({ name: 'paid_on', type: 'date' }) paidOn: string;
}
