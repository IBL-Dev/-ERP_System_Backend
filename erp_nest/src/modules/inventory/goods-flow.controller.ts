import { BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { DataSource } from 'typeorm';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import { GoodsReceipt } from './entities/goods-receipt.entity.js';
import { InventoryItem } from './entities/inventory.entity.js';
import { makeAvailable } from './make-available.js';
import { Warehouse } from './entities/warehouse.entity.js';

class ReceiptDto {
  @IsInt() @Min(1) itemId: number;
  @IsInt() @Min(1) warehouseId: number;
  @IsInt() @Min(1) @Max(1_000_000) quantity: number;
  @IsOptional() @IsNumber() @Min(0) @Max(1_000_000_000) unitCost?: number;
  @IsOptional() @IsString() @MaxLength(255) note?: string;
  @IsOptional() @IsString() @MaxLength(80) serialNo?: string;
  @IsOptional() @IsString() @MaxLength(80) batchNo?: string;
  @IsOptional() @IsDateString() expiryDate?: string;
}
class StatusDto {
  @IsIn(['received', 'available']) status: 'received' | 'available';
}
const NEXT = { in_transit: 'received', received: 'available', available: null } as const;
const relations = { item: true, warehouse: true };

@Controller('api/inventory/goods-flow')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(RoleName.ADMIN)
export class GoodsFlowController {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  @Get() all() {
    return this.db.getRepository(GoodsReceipt).find({ relations, order: { id: 'DESC' }, take: 500 });
  }
  @Get(':id') async one(@Param('id', ParseIntPipe) id: number) {
    const found = await this.db.getRepository(GoodsReceipt).findOne({ where: { id }, relations });
    if (!found) throw new NotFoundException('Record not found');
    return found;
  }
  /** Records incoming stock. It is not counted until it becomes available. */
  @Post() async add(@Body() d: ReceiptDto) {
    if (!(await this.db.getRepository(InventoryItem).existsBy({ id: d.itemId }))) throw new NotFoundException('Item not found');
    const warehouse = await this.db.getRepository(Warehouse).findOneBy({ warehouseId: d.warehouseId });
    if (!warehouse?.isActive) throw new BadRequestException('Warehouse is not active');
    if (d.serialNo) {
      if (await this.db.getRepository(GoodsReceipt).existsBy({ serialNo: d.serialNo })) throw new BadRequestException('Serial number already exists');
    }
    return this.db.getRepository(GoodsReceipt).save({ ...d, unitCost: String(d.unitCost ?? 0), status: 'in_transit' });
  }
  @Patch(':id/status') move(@Param('id', ParseIntPipe) id: number, @Body() d: StatusDto) {
    return this.db.transaction(async (m) => {
      const receipt = await m.findOne(GoodsReceipt, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!receipt) throw new NotFoundException('Record not found');
      if (NEXT[receipt.status] !== d.status) throw new BadRequestException(`Cannot change ${receipt.status} to ${d.status}`);
      if (d.status === 'available') {
        if (receipt.poItemId) throw new BadRequestException('This delivery belongs to a purchase order. Confirm its goods receipt in Supplier to add it to stock.');
        return makeAvailable(m, receipt, `Goods flow #${id}`);
      }
      receipt.status = d.status;
      return m.save(receipt);
    });
  }
}
