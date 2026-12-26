import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import type { Relation } from 'typeorm';
import { CreatedAtColumn, UpdatedAtColumn } from '../../../common/utils/columns.js';
import { decimalTransformer } from '../../../common/utils/decimal.transformer.js';
import { InventoryItem } from '../../inventory/entities/inventory.entity.js';
import { User } from '../../users/entities/user.entity.js';

@Entity('suppliers')
export class Supplier {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'first_name', type: 'varchar' }) firstName: string;
  @Column({ name: 'last_name', type: 'varchar' }) lastName: string;
  @Column({ name: 'phone', type: 'varchar' }) phone: string;
  @Column({ name: 'designation', type: 'varchar' }) designation: string;
  @Column({ name: 'email', type: 'varchar' }) email: string;
  @Column({ name: 'company_name', type: 'varchar' }) companyName: string;
  @Column({ name: 'category', type: 'varchar' }) category: string;
  @Column({ name: 'address', type: 'varchar' }) address: string;
  @Column({ name: 'lead_time_days', type: 'int' }) leadTimeDays: number;
  @Column({ name: 'status', type: 'varchar' }) status: string;
  @Column({ name: 'rating', type: 'decimal', precision: 2, scale: 1, transformer: decimalTransformer }) rating: number;
  @CreatedAtColumn() createdAt: Date;
  @UpdatedAtColumn() updatedAt: Date;
}

@Entity('supplier_contacts')
export class SupplierContact {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'supplier_id', type: 'int' }) supplierId: number;
  @Column({ name: 'contact_name', type: 'varchar' }) contactName: string;
  @Column({ name: 'phone', type: 'varchar' }) phone: string;
  @Column({ name: 'email', type: 'varchar' }) email: string;
  @Column({ name: 'designation', type: 'varchar', nullable: true }) designation: string | null;
  @Column({ name: 'is_primary', type: 'boolean' }) isPrimary: boolean;
  @ManyToOne(() => Supplier) @JoinColumn({ name: 'supplier_id' }) supplier?: Relation<Supplier>;
  @CreatedAtColumn() createdAt: Date;
  @UpdatedAtColumn() updatedAt: Date;
}

@Entity('supplier_contracts')
export class SupplierContract {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'supplier_id', type: 'int' }) supplierId: number;
  @Column({ name: 'contract_number', type: 'varchar' }) contractNumber: string;
  @Column({ name: 'title', type: 'varchar' }) title: string;
  @Column({ name: 'start_date', type: 'date' }) startDate: string;
  @Column({ name: 'end_date', type: 'date' }) endDate: string;
  @Column({ name: 'contract_value', type: 'decimal', precision: 14, scale: 2, transformer: decimalTransformer }) contractValue: number;
  @Column({ name: 'status', type: 'varchar' }) status: string;
  @Column({ name: 'payment_terms_days', type: 'int' }) paymentTermsDays: number;
  @Column({ name: 'description', type: 'text', nullable: true }) description: string | null;
  @Column({ name: 'file_name', type: 'varchar', nullable: true }) fileName: string | null;
  @Column({ name: 'file_size', type: 'int', nullable: true }) fileSize: number | null;
  @Column({ name: 'file_type', type: 'varchar', nullable: true }) fileType: string | null;
  @ManyToOne(() => Supplier) @JoinColumn({ name: 'supplier_id' }) supplier?: Relation<Supplier>;
  @OneToMany(() => SupplierContractPrice, (row) => row.contract) prices?: Relation<SupplierContractPrice>[];
  @CreatedAtColumn() createdAt: Date;
  @UpdatedAtColumn() updatedAt: Date;
}

@Entity('supplier_contract_prices')
export class SupplierContractPrice {
  @PrimaryColumn({ name: 'contract_id', type: 'int' }) contractId: number;
  @Column({ name: 'unit_price', type: 'decimal', precision: 12, scale: 2, transformer: decimalTransformer }) unitPrice: number;
  @PrimaryColumn({ name: 'item_id', type: 'int' }) productId: number;
  @ManyToOne(() => SupplierContract) @JoinColumn({ name: 'contract_id' }) contract?: Relation<SupplierContract>;
  @ManyToOne(() => InventoryItem) @JoinColumn({ name: 'item_id' }) product?: Relation<InventoryItem>;
}

@Entity('supplier_requisitions')
export class SupplierRequisition {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'item_id', type: 'int' }) productId: number;
  @Column({ name: 'quantity', type: 'int' }) quantity: number;
  @Column({ name: 'supplier_id', type: 'int' }) supplierId: number;
  @Column({ name: 'unit_price', type: 'decimal', precision: 12, scale: 2, transformer: decimalTransformer }) unitPrice: number;
  @Column({ name: 'department', type: 'varchar' }) department: string;
  @Column({ name: 'reason', type: 'varchar' }) reason: string;
  @Column({ name: 'requester_id', type: 'int', nullable: true }) requesterId: number | null;
  @Column({ name: 'created_by', type: 'int' }) createdBy: number;
  @Column({ name: 'decided_by', type: 'int', nullable: true }) decidedBy: number | null;
  @Column({ name: 'status', type: 'varchar' }) status: string;
  @ManyToOne(() => User) @JoinColumn({ name: 'requester_id' }) requester?: Relation<User>;
  @ManyToOne(() => User) @JoinColumn({ name: 'decided_by' }) decider?: Relation<User>;
  @CreatedAtColumn() createdAt: Date;
  @UpdatedAtColumn() updatedAt: Date;
}

@Entity('purchase_orders')
export class PurchaseOrder {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'po_number', type: 'varchar' }) poNumber: string;
  @Column({ name: 'supplier_id', type: 'int' }) supplierId: number;
  @Column({ name: 'order_date', type: 'date' }) orderDate: string;
  @Column({ name: 'expected_date', type: 'date' }) expectedDate: string;
  @Column({ name: 'status', type: 'varchar' }) status: string;
  @Column({ name: 'total_amount', type: 'decimal', precision: 14, scale: 2, transformer: decimalTransformer }) totalAmount: number;
  @Column({ name: 'requisition_id', type: 'int', nullable: true }) requisitionId: number | null;
  @Column({ name: 'created_by', type: 'int' }) createdBy: number;
  @ManyToOne(() => Supplier) @JoinColumn({ name: 'supplier_id' }) supplier?: Relation<Supplier>;
  @ManyToOne(() => User) @JoinColumn({ name: 'created_by' }) creator?: Relation<User>;
  @OneToMany(() => PurchaseOrderItem, (row) => row.order) items?: Relation<PurchaseOrderItem>[];
  @CreatedAtColumn() createdAt: Date;
  @UpdatedAtColumn() updatedAt: Date;
}

@Entity('purchase_order_items')
export class PurchaseOrderItem {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'purchase_order_id', type: 'int' }) purchaseOrderId: number;
  @Column({ name: 'item_id', type: 'int' }) productId: number;
  @Column({ name: 'quantity', type: 'int' }) quantity: number;
  @Column({ name: 'unit_price', type: 'decimal', precision: 12, scale: 2, transformer: decimalTransformer }) unitPrice: number;
  @Column({ name: 'sub_total', type: 'decimal', precision: 14, scale: 2, transformer: decimalTransformer }) subTotal: number;
  @ManyToOne(() => PurchaseOrder) @JoinColumn({ name: 'purchase_order_id' }) order?: Relation<PurchaseOrder>;
  @ManyToOne(() => InventoryItem) @JoinColumn({ name: 'item_id' }) product?: Relation<InventoryItem>;
  @CreatedAtColumn() createdAt: Date;
  @UpdatedAtColumn() updatedAt: Date;
}

@Entity('supplier_goods_receipts')
export class SupplierGoodsReceipt {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'grn_number', type: 'varchar' }) grnNumber: string;
  @Column({ name: 'purchase_order_id', type: 'int' }) purchaseOrderId: number;
  @Column({ name: 'supplier_id', type: 'int' }) supplierId: number;
  @Column({ name: 'warehouse_id', type: 'int' }) warehouseId: number;
  @Column({ name: 'received_date', type: 'date' }) receivedDate: string;
  @Column({ name: 'received_by', type: 'int' }) receivedBy: number;
  @Column({ name: 'status', type: 'varchar' }) status: string;
  @Column({ name: 'accepted_quantity', type: 'int' }) acceptedQuantity: number;
  @Column({ name: 'invoice_amount', type: 'decimal', precision: 14, scale: 2, transformer: decimalTransformer }) invoiceAmount: number;
  @Column({ name: 'void_reason', type: 'varchar', nullable: true }) voidReason: string | null;
  @Column({ name: 'created_by', type: 'int' }) createdBy: number;
  @ManyToOne(() => PurchaseOrder) @JoinColumn({ name: 'purchase_order_id' }) order?: Relation<PurchaseOrder>;
  @ManyToOne(() => Supplier) @JoinColumn({ name: 'supplier_id' }) supplier?: Relation<Supplier>;
  @ManyToOne(() => User) @JoinColumn({ name: 'received_by' }) receiver?: Relation<User>;
  @OneToMany(() => SupplierGoodsReceiptItem, (row) => row.receipt) items?: Relation<SupplierGoodsReceiptItem>[];
  @CreatedAtColumn() createdAt: Date;
  @UpdatedAtColumn() updatedAt: Date;
}

@Entity('supplier_goods_receipt_items')
export class SupplierGoodsReceiptItem {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'goods_receipt_id', type: 'int' }) goodsReceiptId: number;
  @Column({ name: 'purchase_order_item_id', type: 'int' }) purchaseOrderItemId: number;
  @Column({ name: 'item_id', type: 'int' }) productId: number;
  @Column({ name: 'ordered_quantity', type: 'int' }) orderedQuantity: number;
  @Column({ name: 'received_quantity', type: 'int' }) receivedQuantity: number;
  @Column({ name: 'accepted_quantity', type: 'int' }) acceptedQuantity: number;
  @Column({ name: 'rejected_quantity', type: 'int' }) rejectedQuantity: number;
  @ManyToOne(() => SupplierGoodsReceipt) @JoinColumn({ name: 'goods_receipt_id' }) receipt?: Relation<SupplierGoodsReceipt>;
  @ManyToOne(() => PurchaseOrderItem) @JoinColumn({ name: 'purchase_order_item_id' }) orderItem?: Relation<PurchaseOrderItem>;
}

@Entity('supplier_payment_notes')
export class SupplierPaymentNote {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'purchase_order_id', type: 'int' }) purchaseOrderId: number;
  @Column({ name: 'supplier_id', type: 'int' }) supplierId: number;
  @Column({ name: 'goods_receipt_id', type: 'int' }) goodsReceiptId: number;
  @Column({ name: 'amount', type: 'decimal', precision: 14, scale: 2, transformer: decimalTransformer }) amount: number;
  @Column({ name: 'sent_on', type: 'date' }) sentOn: string;
  @Column({ name: 'due_on', type: 'date' }) dueOn: string;
  @Column({ name: 'paid_on', type: 'date', nullable: true }) paidOn: string | null;
  @Column({ name: 'status', type: 'varchar' }) status: string;
  @ManyToOne(() => PurchaseOrder) @JoinColumn({ name: 'purchase_order_id' }) order?: Relation<PurchaseOrder>;
  @CreatedAtColumn() createdAt: Date;
  @UpdatedAtColumn() updatedAt: Date;
}

@Entity('supplier_performance')
export class SupplierPerformance {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'supplier_id', type: 'int' }) supplierId: number;
  @Column({ name: 'purchase_order_id', type: 'int', nullable: true }) purchaseOrderId: number | null;
  @Column({ name: 'period_start', type: 'date' }) periodStart: string;
  @Column({ name: 'period_end', type: 'date' }) periodEnd: string;
  @Column({ name: 'rating', type: 'decimal', precision: 2, scale: 1, transformer: decimalTransformer }) rating: number;
  @Column({ name: 'delivery_performance', type: 'decimal', precision: 5, scale: 2, transformer: decimalTransformer }) deliveryPerformance: number;
  @Column({ name: 'quality_performance', type: 'decimal', precision: 5, scale: 2, transformer: decimalTransformer }) qualityPerformance: number;
  @Column({ name: 'responsiveness', type: 'decimal', precision: 5, scale: 2, transformer: decimalTransformer, nullable: true }) responsiveness: number | null;
  @Column({ name: 'overall_score', type: 'decimal', precision: 5, scale: 2, transformer: decimalTransformer }) overallScore: number;
  @Column({ name: 'evaluation_date', type: 'date' }) evaluationDate: string;
  @Column({ name: 'comments', type: 'varchar', nullable: true }) comments: string | null;
  @Column({ name: 'created_by', type: 'int' }) createdBy: number;
  @ManyToOne(() => Supplier) @JoinColumn({ name: 'supplier_id' }) supplier?: Relation<Supplier>;
  @CreatedAtColumn() createdAt: Date;
  @UpdatedAtColumn() updatedAt: Date;
}
