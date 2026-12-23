import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryCategory, InventoryItem, StockTransaction } from './entities/inventory.entity.js';
import { InventoryController } from './inventory.controller.js';
import { GoodsFlowController } from './goods-flow.controller.js';
import { GoodsReceipt } from './entities/goods-receipt.entity.js';
import { WarehousesController } from './warehouses.controller.js';
import { Warehouse, WarehouseLocation } from './entities/warehouse.entity.js';
import { InventoryService } from './inventory.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([InventoryCategory, InventoryItem, StockTransaction, Warehouse, WarehouseLocation, GoodsReceipt])],
  controllers: [InventoryController, WarehousesController, GoodsFlowController],
  providers: [InventoryService],
})
export class InventoryModule {}
