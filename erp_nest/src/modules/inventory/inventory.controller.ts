import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import { CategoryDto, CreateItemDto, ListDto, StockDto, TxFilterDto, UpdateItemDto } from './dto/inventory.dto.js';
import { InventoryService } from './inventory.service.js';

@Controller('api/inventory')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(RoleName.ADMIN) // super_admin always passes in RolesGuard
export class InventoryController {
  constructor(private readonly s: InventoryService) {}
  @Get('dashboard') dashboard() { return this.s.dashboard(); }
  @Get('categories') categories() { return this.s.listCategories(); }
  @Get('categories/:id') category(@Param('id', ParseIntPipe) id: number) { return this.s.category(id); }
  @Post('categories') addCategory(@Body() d: CategoryDto) { return this.s.saveCategory(d); }
  @Patch('categories/:id') editCategory(@Param('id', ParseIntPipe) id: number, @Body() d: CategoryDto) { return this.s.saveCategory(d, id); }
  @Delete('categories/:id') removeCategory(@Param('id', ParseIntPipe) id: number) { return this.s.removeCategory(id); }
  @Get('items') items(@Query() q: ListDto) { return this.s.listItems(q); }
  @Get('items/:id') item(@Param('id', ParseIntPipe) id: number) { return this.s.item(id); }
  @Post('items') addItem(@Body() d: CreateItemDto) { return this.s.saveItem(d); }
  @Patch('items/:id') editItem(@Param('id', ParseIntPipe) id: number, @Body() d: UpdateItemDto) { return this.s.saveItem(d, id); }
  @Delete('items/:id') removeItem(@Param('id', ParseIntPipe) id: number) { return this.s.removeItem(id); }
  @Get('transactions') transactions(@Query() f: TxFilterDto) { return this.s.transactions(f); }
  @Get('transactions/:id') transaction(@Param('id', ParseIntPipe) id: number) { return this.s.transaction(id); }
  @Post('transactions') move(@Body() d: StockDto) { return this.s.moveStock(d); }
}
