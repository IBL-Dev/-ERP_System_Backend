import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import * as Dto from './dto/supplier.dto.js';
import { PurchasingService } from './purchasing.service.js';
import { SuppliersService } from './suppliers.service.js';

const Id = (name = 'id') => Param(name, ParseIntPipe);

/** The screens load several lists at once, so the limit is higher than the global 20 per minute. */
@Controller('api/supplier')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(RoleName.ADMIN) // super_admin always passes in RolesGuard
@Throttle({ default: { limit: 300, ttl: 60_000 } })
export class SupplierController {
  constructor(private readonly s: SuppliersService, private readonly p: PurchasingService) {}

  @Get('suppliers') suppliers(@Query() q: Dto.ListQuery) { return this.s.list(q); }
  @Get('suppliers/:id') supplier(@Id() id: number) { return this.s.get(id); }
  @Post('suppliers') addSupplier(@Body() d: Dto.SupplierCreate) { return this.s.create(d); }
  /** Also activates / deactivates: { status: 'active' | 'on-hold' }. */
  @Patch('suppliers/:id') editSupplier(@Id() id: number, @Body() d: Dto.SupplierPatch) { return this.s.update(id, d); }
  @Delete('suppliers/:id') removeSupplier(@Id() id: number) { return this.s.remove(id); }

  @Get('suppliers/:id/contacts') contacts(@Id() id: number) { return this.s.contacts(id); }
  @Get('contacts/:id') contact(@Id() id: number) { return this.s.contact(id); }
  @Post('contacts') addContact(@Body() d: Dto.ContactCreate) { return this.s.addContact(d); }
  @Patch('contacts/:id') editContact(@Id() id: number, @Body() d: Dto.ContactPatch) { return this.s.updateContact(id, d); }
  @Patch('contacts/:id/primary') primary(@Id() id: number) { return this.s.setPrimary(id); }
  @Delete('contacts/:id') removeContact(@Id() id: number) { return this.s.removeContact(id); }

  @Get('contracts') contracts(@Query() q: Dto.ListQuery) { return this.s.contracts(q); }
  @Get('contracts/:id') contract(@Id() id: number) { return this.s.contract(id); }
  @Post('contracts') addContract(@Body() d: Dto.ContractCreate) { return this.s.createContract(d); }
  @Patch('contracts/:id') editContract(@Id() id: number, @Body() d: Dto.ContractPatch) { return this.s.updateContract(id, d); }
  @Delete('contracts/:id') removeContract(@Id() id: number) { return this.s.removeContract(id); }
  @Put('contracts/:id/prices/:productId') price(@Id() id: number, @Id('productId') productId: number, @Body() d: Dto.PriceDto) { return this.s.setPrice(id, productId, d.unitPrice); }

  @Get('requisitions') requisitions(@Query() q: Dto.ListQuery) { return this.p.requisitions(q); }
  @Post('requisitions') reorder(@Body() d: Dto.RequisitionCreate, @CurrentUser() u: AuthenticatedUser) { return this.p.requestReorder(d.productId, u.id); }
  @Patch('requisitions/:id/decision') decide(@Id() id: number, @Body() d: Dto.DecisionDto, @CurrentUser() u: AuthenticatedUser) { return this.p.decide(id, d.decision, u); }

  @Get('purchase-orders') orders(@Query() q: Dto.ListQuery) { return this.p.orders(q); }
  @Get('purchase-orders/:id') order(@Id() id: number) { return this.p.order(id); }
  @Post('purchase-orders') addOrder(@Body() d: Dto.OrderCreate, @CurrentUser() u: AuthenticatedUser) { return this.p.createOrder(d, u.id); }
  @Patch('purchase-orders/:id') editOrder(@Id() id: number, @Body() d: Dto.OrderPatch) { return this.p.updateOrder(id, d); }
  @Patch('purchase-orders/:id/status') orderStatus(@Id() id: number, @Body() d: Dto.OrderStatusDto) { return this.p.setStatus(id, d.status); }
  @Get('purchase-orders/:id/items') orderItems(@Id() id: number) { return this.p.items(id); }
  @Post('purchase-orders/:id/items') addItem(@Id() id: number, @Body() d: Dto.OrderLineDto) { return this.p.addItem(id, d); }
  @Patch('purchase-orders/:id/items/:itemId') editItem(@Id() id: number, @Id('itemId') itemId: number, @Body() d: Dto.QuantityDto) { return this.p.changeItem(id, itemId, d.quantity); }
  @Delete('purchase-orders/:id/items/:itemId') removeItem(@Id() id: number, @Id('itemId') itemId: number) { return this.p.changeItem(id, itemId, null); }
  @Get('purchase-orders/:id/goods-receipts') orderReceipts(@Id() id: number) { return this.p.receiptsForOrder(id); }

  /** Read-only views of Inventory data for these screens. */
  @Get('products') products() { return this.p.products(); }
  @Get('warehouses') warehouses() { return this.p.warehouses(); }
  @Get('receivers') receivers() { return this.p.receivers(); }
  @Get('goods-receipts') receipts(@Query() q: Dto.ListQuery) { return this.p.receipts(q); }
  @Get('goods-receipts/:id') receipt(@Id() id: number) { return this.p.receipt(id); }
  @Post('goods-receipts') addReceipt(@Body() d: Dto.ReceiptCreate, @CurrentUser() u: AuthenticatedUser) { return this.p.createReceipt(d, u.id); }
  @Patch('goods-receipts/:id') editReceipt(@Id() id: number, @Body() d: Dto.ReceiptPatch) { return this.p.updateReceipt(id, d); }
  @Post('goods-receipts/:id/confirm') confirm(@Id() id: number) { return this.p.confirmReceipt(id); }
  @Post('goods-receipts/:id/void') voidReceipt(@Id() id: number, @Body() d: Dto.VoidDto) { return this.p.voidReceipt(id, d.reason); }

  @Get('deliveries') deliveries() { return this.s.deliveries(); }
  @Get('payment-notes') notes(@Query() q: Dto.ListQuery) { return this.p.paymentNotes(q); }
  /** Paying belongs to Finance, which only Super Admin can open. */
  @Patch('payment-notes/:id/pay') @Roles(RoleName.SUPER_ADMIN) pay(@Id() id: number) { return this.p.payNote(id); }

  @Get('performance') performance(@Query() q: Dto.ListQuery) { return this.s.performance(q); }
  @Get('performance/supplier/:id') supplierPerformance(@Id() id: number) { return this.s.supplierPerformance(id); }
  @Get('performance/:id') evaluation(@Id() id: number) { return this.s.evaluation(id); }
  @Post('performance') addPerformance(@Body() d: Dto.PerformanceCreate, @CurrentUser() u: AuthenticatedUser) { return this.s.createPerformance(d, u.id); }
  @Patch('performance/:id') editPerformance(@Id() id: number, @Body() d: Dto.PerformanceDto) { return this.s.updatePerformance(id, d); }
  @Delete('performance/:id') removePerformance(@Id() id: number) { return this.s.removePerformance(id); }
}
