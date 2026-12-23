import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryCategory, InventoryItem, StockTransaction } from './entities/inventory.entities.js';
import { InventoryController } from './inventory.controller.js';
import { WarehousesController } from './warehouses.controller.js';
import { Warehouse, WarehouseLocation } from './entities/warehouse.entity.js';
import { InventoryService } from './inventory.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([InventoryCategory, InventoryItem, StockTransaction, Warehouse, WarehouseLocation])],
  controllers: [InventoryController, WarehousesController],
  providers: [InventoryService],
})
export class InventoryModule {}
