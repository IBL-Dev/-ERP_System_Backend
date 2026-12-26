import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import { CustomersService } from './customers.service.js';
import { DocumentsService } from './documents.service.js';
import * as Dto from './dto/sales.dto.js';
import { PriceRulesService } from './price-rules.service.js';

const Id = (name = 'id') => Param(name, ParseIntPipe);
type User = AuthenticatedUser;

/** The screens load several lists at once, so the limit is higher than the global 20 per minute. */
@Controller('api/sales')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(RoleName.ADMIN) // super_admin always passes in RolesGuard
@Throttle({ default: { limit: 600, ttl: 60_000 } })
export class SalesController {
  constructor(
    private readonly c: CustomersService,
    private readonly d: DocumentsService,
    private readonly r: PriceRulesService,
  ) {}

  @Get('products') products() { return this.d.products(); }

  @Get('customers') customers(@Query() q: Dto.ListQuery) { return this.c.list(q); }
  @Get('customers/:id') customer(@Id() id: number) { return this.c.get(id); }
  @Post('customers') addCustomer(@Body() b: Dto.CustomerDto, @CurrentUser() u: User) { return this.c.create(b, u.email); }
  @Patch('customers/:id') editCustomer(@Id() id: number, @Body() b: Dto.CustomerPatch) { return this.c.update(id, b); }
  @Delete('customers/:id') @HttpCode(204) removeCustomer(@Id() id: number) { return this.c.remove(id); }

  @Get('customers/:id/contacts') contacts(@Id() id: number) { return this.c.contacts(id); }
  @Post('customers/:id/contacts') addContact(@Id() id: number, @Body() b: Dto.ContactDto) { return this.c.addContact(id, b); }
  @Get('contacts/:id') contact(@Id() id: number) { return this.c.contact(id); }
  @Patch('contacts/:id') editContact(@Id() id: number, @Body() b: Dto.ContactPatch) { return this.c.updateContact(id, b); }
  @Patch('contacts/:id/primary') primary(@Id() id: number) { return this.c.setPrimary(id); }
  @Delete('contacts/:id') @HttpCode(204) removeContact(@Id() id: number) { return this.c.removeContact(id); }

  @Get('communications') communications() { return this.c.communications(); }
  @Post('customers/:id/communications') log(@Id() id: number, @Body() b: Dto.CommunicationDto, @CurrentUser() u: User) { return this.c.log(id, b, u.email); }

  @Get('quotations') quotations(@Query() q: Dto.ListQuery) { return this.d.quotations(q); }
  @Post('quotations/preview') @HttpCode(200) preview(@Body() b: Dto.PreviewDto) { return this.d.price(this.d.manager, b.customerId, b.items); }
  @Get('quotations/:id') quotation(@Id() id: number) { return this.d.quotation(id); }
  @Post('quotations') addQuotation(@Body() b: Dto.QuotationDto, @CurrentUser() u: User) { return this.d.createQuotation(b, u.id); }
  @Patch('quotations/:id') editQuotation(@Id() id: number, @Body() b: Dto.QuotationPatch) { return this.d.updateQuotation(id, b); }
  @Patch('quotations/:id/status') quotationStatus(@Id() id: number, @Body() b: Dto.QuotationStatusDto) { return this.d.setQuotationStatus(id, b.status); }
  @Delete('quotations/:id') @HttpCode(204) removeQuotation(@Id() id: number) { return this.d.removeQuotation(id); }
  @Post('quotations/:id/convert') convert(@Id() id: number, @CurrentUser() u: User) { return this.d.convert(id, u.id); }
  @Get('quotations/:id/items') async quotationItems(@Id() id: number) { return (await this.d.quotation(id)).items; }
  @Post('quotations/:id/items') addQuotationItem(@Id() id: number, @Body() b: Dto.LineDto) { return this.d.changeQuotationItem(id, { add: b }); }
  @Patch('quotations/:id/items/:itemId') editQuotationItem(@Id() id: number, @Id('itemId') itemId: number, @Body() b: Dto.QuantityDto) { return this.d.changeQuotationItem(id, { itemId, quantity: b.quantity }); }
  @Delete('quotations/:id/items/:itemId') removeQuotationItem(@Id() id: number, @Id('itemId') itemId: number) { return this.d.changeQuotationItem(id, { itemId, quantity: null }); }

  @Get('orders') orders(@Query() q: Dto.ListQuery) { return this.d.orders(q); }
  @Get('orders/:id') order(@Id() id: number) { return this.d.order(id); }
  @Post('orders') addOrder(@Body() b: Dto.OrderDto, @CurrentUser() u: User) { return this.d.createOrder(b, u.id); }
  @Patch('orders/:id') editOrder(@Id() id: number, @Body() b: Dto.OrderPatch) { return this.d.updateOrder(id, b); }
  /** Moves an order on (picked, packed, shipped) or cancels it. */
  @Patch('orders/:id/status') orderStatus(@Id() id: number, @Body() b: Dto.OrderStatusDto) { return this.d.setOrderStatus(id, b.status); }
  @Get('orders/:id/items') async orderItems(@Id() id: number) { return (await this.d.order(id)).items; }
  @Post('orders/:id/items') addOrderItem(@Id() id: number, @Body() b: Dto.LineDto) { return this.d.changeOrderItem(id, { add: b }); }
  @Patch('orders/:id/items/:itemId') editOrderItem(@Id() id: number, @Id('itemId') itemId: number, @Body() b: Dto.QuantityDto) { return this.d.changeOrderItem(id, { itemId, quantity: b.quantity }); }
  @Delete('orders/:id/items/:itemId') removeOrderItem(@Id() id: number, @Id('itemId') itemId: number) { return this.d.changeOrderItem(id, { itemId, quantity: null }); }

  @Get('price-rules') rules(@Query() q: Dto.ListQuery) { return this.r.list(q); }
  @Get('price-rules/applicable') applicable(@Query() q: Dto.ListQuery) { return this.r.applicable(q); }
  @Get('price-rules/:id') rule(@Id() id: number) { return this.r.get(id); }
  @Post('price-rules') addRule(@Body() b: Dto.PriceRuleDto) { return this.r.create(b); }
  /** Also activates / deactivates: { status: 'active' | 'inactive' }. */
  @Patch('price-rules/:id') editRule(@Id() id: number, @Body() b: Dto.PriceRulePatch) { return this.r.update(id, b); }
  @Delete('price-rules/:id') @HttpCode(204) removeRule(@Id() id: number) { return this.r.remove(id); }

  @Get('invoices') invoices() { return this.d.invoices(); }
  @Post('orders/:id/invoice') requestInvoice(@Id() id: number) { return this.d.requestInvoice(id); }
  /** Issuing and collecting are Finance actions, which only Super Admin may do. */
  @Patch('invoices/:id/issue') @Roles(RoleName.SUPER_ADMIN) issue(@Id() id: number) { return this.d.issueInvoice(id); }
  @Post('invoices/:id/payments') @Roles(RoleName.SUPER_ADMIN) pay(@Id() id: number, @Body() b: Dto.PaymentDto) { return this.d.pay(id, b.amount); }
}
