import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomersService } from './customers.service.js';
import { DocumentsService } from './documents.service.js';
import * as E from './entities/sales.entities.js';
import { PriceRulesService } from './price-rules.service.js';
import { SalesController } from './sales.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([
    E.Customer, E.CustomerContact, E.Communication, E.Quotation, E.QuotationItem,
    E.SalesOrder, E.SalesOrderItem, E.PriceRule, E.SalesInvoice, E.SalesPayment,
  ])],
  controllers: [SalesController],
  providers: [CustomersService, DocumentsService, PriceRulesService],
})
export class SalesModule {}
