import { Body, ConflictException, Controller, Delete, Get, NotFoundException, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsBoolean, IsInt, IsNotEmpty, IsString, MaxLength, Min, ValidateIf } from 'class-validator';
import { Repository } from 'typeorm';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import { Warehouse, WarehouseLocation } from './entities/warehouse.entity.js';

// ValidateIf lets PATCH omit a field while still rejecting null.
const given = (_: unknown, v: unknown) => v !== undefined;
class WarehousePatch {
  @ValidateIf(given) @IsString() @IsNotEmpty() @MaxLength(100) name?: string;
  @ValidateIf(given) @IsString() @MaxLength(255) address?: string;
  @ValidateIf(given) @IsBoolean() isActive?: boolean;
}
class WarehouseCreate extends WarehousePatch {
  @IsString() @IsNotEmpty() declare name: string;
}
class LocationPatch {
  @ValidateIf(given) @IsString() @IsNotEmpty() @MaxLength(30) locationType?: string;
  @ValidateIf(given) @IsBoolean() isActive?: boolean;
}
class LocationCreate extends LocationPatch {
  @IsInt() @Min(1) warehouseId: number;
  @IsString() @IsNotEmpty() declare locationType: string;
}

@Controller('api/inventory')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(RoleName.ADMIN)
export class WarehousesController {
  constructor(
    @InjectRepository(Warehouse) private readonly warehouses: Repository<Warehouse>,
    @InjectRepository(WarehouseLocation) private readonly locations: Repository<WarehouseLocation>,
  ) {}
  @Get('warehouses') all() { return this.warehouses.find({ order: { name: 'ASC' } }); }
  @Get('warehouses/:id') async one(@Param('id', ParseIntPipe) id: number) {
    const found = await this.warehouses.findOneBy({ warehouseId: id });
    if (!found) throw new NotFoundException('Warehouse not found');
    return found;
  }
  @Post('warehouses') add(@Body() d: WarehouseCreate) { return this.warehouses.save(d); }
  @Patch('warehouses/:id') async edit(@Param('id', ParseIntPipe) id: number, @Body() d: WarehousePatch) {
    return this.warehouses.save({ ...(await this.one(id)), ...d });
  }
  @Delete('warehouses/:id') async remove(@Param('id', ParseIntPipe) id: number) {
    await this.one(id);
    if (await this.locations.countBy({ warehouseId: id })) throw new ConflictException('Warehouse has locations; deactivate it instead');
    const [{ n }] = await this.warehouses.query('SELECT COUNT(*) AS n FROM goods_receipts WHERE warehouse_id = ?', [id]);
    if (Number(n)) throw new ConflictException('Warehouse has stock records; deactivate it instead');
    await this.warehouses.delete(id);
  }
  @Get('warehouses/:id/locations') async byWarehouse(@Param('id', ParseIntPipe) id: number) {
    await this.one(id);
    return this.locations.findBy({ warehouseId: id });
  }
  @Get('locations') allLocations() { return this.locations.find({ relations: { warehouse: true } }); }
  @Get('locations/:id') async location(@Param('id', ParseIntPipe) id: number) {
    const found = await this.locations.findOneBy({ locationId: id });
    if (!found) throw new NotFoundException('Location not found');
    return found;
  }
  @Post('locations') async addLocation(@Body() d: LocationCreate) {
    await this.one(d.warehouseId);
    return this.locations.save(d);
  }
  @Patch('locations/:id') async editLocation(@Param('id', ParseIntPipe) id: number, @Body() d: LocationPatch) {
    return this.locations.save({ ...(await this.location(id)), ...d });
  }
  @Delete('locations/:id') async removeLocation(@Param('id', ParseIntPipe) id: number) {
    await this.location(id);
    await this.locations.delete(id);
  }
}
