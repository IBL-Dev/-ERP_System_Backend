import { describe, expect, it } from 'vitest';
import type { PriceRule } from './entities/sales.entities.js';
import { priceLine, totals } from './pricing.js';

const rule = (r: Partial<PriceRule>): PriceRule =>
  ({
    status: 'active', minimumQuantity: 1, productId: null, customerId: null, customerTier: null,
    unitPrice: null, discountPercentage: null, discountAmount: null, startDate: null, endDate: null, ...r,
  }) as PriceRule;

const rules = [
  rule({ ruleType: 'quantity_price', productId: 1, unitPrice: 129 }),
  rule({ ruleType: 'quantity_price', productId: 1, minimumQuantity: 10, unitPrice: 119 }),
  rule({ ruleType: 'tier_discount', customerTier: 'gold', discountPercentage: 10 }),
  rule({ ruleType: 'discount', productId: 1, discountPercentage: 5 }),
];
const gold = { id: 1, tier: 'gold' };
const price = (quantity: number, set = rules, day = '2026-12-26') => priceLine({ productId: 1, quantity }, gold, set, day);

describe('priceLine', () => {
  it('uses the quantity break', () => {
    expect(price(9)?.unitPrice).toBe(129);
    expect(price(10)?.unitPrice).toBe(119);
  });
  it('takes only the largest discount', () => {
    expect(price(10)).toMatchObject({ discountAmount: 119, subTotal: 1071, discountPercent: 10 });
  });
  it('ignores inactive and out-of-date rules', () => {
    const old = [rules[0], rule({ ruleType: 'discount', discountPercentage: 50, endDate: '2026-01-01' })];
    expect(price(1, old)?.subTotal).toBe(129);
  });
  it('returns null without a price', () => {
    expect(priceLine({ productId: 2, quantity: 1 }, gold, rules, '2026-12-26')).toBeNull();
  });
  it('totals in cents', () => {
    const l = price(10)!;
    expect(totals([l, l])).toEqual({ subTotal: 2380, discountAmount: 238, taxAmount: 0, totalAmount: 2142 });
  });
});
