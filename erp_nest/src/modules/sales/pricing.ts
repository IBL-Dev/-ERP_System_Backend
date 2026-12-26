import type { PriceRule } from './entities/sales.entities.js';

export interface PricedLine {
  productId: number;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  discountAmount: number;
  taxAmount: number;
  subTotal: number;
}

const MAX_CENTS = 99_999_999_999_999;
const cents = (n: number) => Math.round(n * 100);

export const inWindow = (r: Pick<PriceRule, 'startDate' | 'endDate'>, day: string) =>
  (!r.startDate || r.startDate <= day) && (!r.endDate || r.endDate >= day);

/**
 * Prices one line. The quantity price break sets the unit price; then only the single largest
 * discount that applies is taken off, so discounts are never stacked. Returns null without a price.
 */
export function priceLine(
  line: { productId: number; quantity: number },
  customer: { id: number; tier: string },
  rules: PriceRule[],
  day: string,
): PricedLine | null {
  const live = rules.filter((r) => r.status === 'active' && inWindow(r, day) && line.quantity >= r.minimumQuantity);
  const mine = live.filter(
    (r) =>
      (r.productId === null || r.productId === line.productId) &&
      (r.customerId === null || r.customerId === customer.id) &&
      (r.customerTier === null || r.customerTier === customer.tier),
  );
  // A customer-specific price wins over a general one, then the highest quantity break.
  const price = mine
    .filter((r) => r.ruleType === 'quantity_price' && r.productId === line.productId)
    .sort((a, b) => Number(b.customerId !== null) - Number(a.customerId !== null) || b.minimumQuantity - a.minimumQuantity)[0];
  if (!price || price.unitPrice === null) return null;

  const gross = cents(price.unitPrice) * line.quantity;
  if (gross > MAX_CENTS) return null;
  const discount = Math.min(
    gross,
    Math.max(
      0,
      ...mine
        .filter((r) => r.ruleType !== 'quantity_price')
        .map((r) => (r.discountPercentage !== null ? Math.round((gross * r.discountPercentage) / 100) : cents(r.discountAmount ?? 0))),
    ),
  );
  return {
    productId: line.productId,
    quantity: line.quantity,
    unitPrice: price.unitPrice,
    discountPercent: gross ? Math.round((discount / gross) * 10_000) / 100 : 0,
    discountAmount: discount / 100,
    taxAmount: 0, // The Sales screens define no tax; the columns are ready for when they do.
    subTotal: (gross - discount) / 100,
  };
}

export function totals(lines: PricedLine[]) {
  const sum = (pick: (l: PricedLine) => number) => lines.reduce((t, l) => t + cents(pick(l)), 0);
  const total = sum((l) => l.subTotal) + sum((l) => l.taxAmount);
  return {
    subTotal: (sum((l) => l.subTotal) + sum((l) => l.discountAmount)) / 100,
    discountAmount: sum((l) => l.discountAmount) / 100,
    taxAmount: sum((l) => l.taxAmount) / 100,
    totalAmount: total / 100,
  };
}
