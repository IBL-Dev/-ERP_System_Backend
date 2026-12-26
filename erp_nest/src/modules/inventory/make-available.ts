import type { EntityManager } from 'typeorm';
import { GoodsReceipt } from './entities/goods-receipt.entity.js';
import { InventoryItem, StockTransaction } from './entities/inventory.entity.js';

/**
 * The one place incoming goods become stock: adds the quantity, records the movement and marks the
 * delivery available. Call it inside a transaction with the receipt row locked.
 */
export async function makeAvailable(m: EntityManager, receipt: GoodsReceipt, note: string): Promise<GoodsReceipt> {
  await m.increment(InventoryItem, { id: receipt.itemId }, 'quantity', receipt.quantity);
  await m.save(m.create(StockTransaction, { itemId: receipt.itemId, type: 'in', quantity: receipt.quantity, note }));
  receipt.status = 'available';
  return m.save(receipt);
}
