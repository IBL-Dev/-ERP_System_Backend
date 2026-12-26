import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import * as E from './entities/supplier.entity.js';
import { PurchasingService } from './purchasing.service.js';
import { SupplierController } from './supplier.controller.js';
import { SuppliersService } from './suppliers.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([
    E.Supplier, E.SupplierContact, E.SupplierContract, E.SupplierContractPrice, E.SupplierRequisition, E.PurchaseOrder,
    E.PurchaseOrderItem, E.SupplierGoodsReceipt, E.SupplierGoodsReceiptItem, E.SupplierPaymentNote, E.SupplierPerformance,
  ])],
  controllers: [SupplierController],
  providers: [SuppliersService, PurchasingService],
})
export class SupplierModule {}
