import { Test } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/app.setup.js';

/** Supplier department end to end, against the REAL database in .env (use a test database). */
const PASSWORD = 'Passw0rd!test';
const run = Date.now();
const mail = (name: string) => `${name}.${run}@supplier.test`;
const day = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

describe('Supplier department (e2e)', () => {
  let nest: any, store: any, db: DataSource;
  let admin: any, boss: any, hr: any, adminId: number;
  const ids: Record<string, number> = {};
  const api = '/api/supplier';
  const stock = async (id: number) => (await db.query('SELECT quantity FROM inventory_items WHERE id = ?', [id]))[0].quantity;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    nest = moduleRef.createNestApplication();
    ({ store } = setupApp(nest));
    await nest.init();
    db = nest.get(DataSource);
    const hash = await bcrypt.hash(PASSWORD, 4);
    const login = async (name: string, role: string) => {
      const user = await db.query('INSERT INTO users (email, password_hash, role_id, is_active) SELECT ?, ?, id, 1 FROM roles WHERE name = ?', [mail(name), hash, role]);
      await db.query('INSERT INTO user_profiles (user_id, first_name, last_name, hire_date) VALUES (?, ?, ?, ?)', [user.insertId, name, 'Tester', '2024-01-15']);
      const agent = request.agent(nest.getHttpServer());
      await agent.post('/api/auth/login').send({ email: mail(name), password: PASSWORD }).expect(200);
      return { agent, id: user.insertId as number };
    };
    ({ agent: admin, id: adminId } = await login('admin', 'admin'));
    ({ agent: boss } = await login('boss', 'super_admin'));
    ({ agent: hr } = await login('hr', 'Hr_manager'));
    ids.warehouse = (await db.query('INSERT INTO warehouses (name) VALUES (?)', [`WH ${run}`])).insertId;
    const category = (await db.query('INSERT INTO inventory_categories (name) VALUES (?)', [`Cat ${run}`])).insertId;
    for (const [key, sku] of [['a', 'A'], ['b', 'B']]) {
      ids[key] = (await db.query('INSERT INTO inventory_items (sku, name, category_id, uom, quantity, min_stock, reorder_qty) VALUES (?, ?, ?, "pcs", 0, 5, 20)', [`${sku}-${run}`, sku, category])).insertId;
    }
  });

  afterAll(async () => {
    store.close();
    await nest.close();
  });

  it('returns 401 without a session and 403 for HR roles', async () => {
    await request(nest.getHttpServer()).get(`${api}/suppliers`).expect(401);
    await hr.get(`${api}/suppliers`).expect(403);
  });

  it('supplier CRUD, validation, search and filters', async () => {
    const body = { firstName: 'Nimal', lastName: 'Perera', phone: '+94 77 123 4567', designation: 'Sales', email: mail('s1'), companyName: `Acme ${run}`, leadTimeDays: 5, rating: 4 };
    ids.supplier = (await admin.post(`${api}/suppliers`).send(body).expect(201)).body.id;
    await admin.post(`${api}/suppliers`).send(body).expect(409);
    await admin.post(`${api}/suppliers`).send({ ...body, email: 'bad', phone: 'x' }).expect(400);
    await admin.patch(`${api}/suppliers/${ids.supplier}`).send({ status: 'on-hold' }).expect(200);
    await admin.patch(`${api}/suppliers/${ids.supplier}`).send({ status: 'active' }).expect(200);
    const list = await admin.get(`${api}/suppliers`).query({ search: `Acme ${run}`, status: 'active', minRating: 4, sort: 'rating' }).expect(200);
    expect(list.body.total).toBe(1);
    await admin.get(`${api}/suppliers`).query({ sort: 'password' }).expect(400);
    const spare = (await admin.post(`${api}/suppliers`).send({ ...body, email: mail('spare') }).expect(201)).body.id;
    await admin.delete(`${api}/suppliers/${spare}`).expect(200);
    await admin.get(`${api}/suppliers/${spare}`).expect(404);
  });

  it('contacts keep exactly one primary', async () => {
    const second = (await admin.post(`${api}/contacts`).send({ supplierId: ids.supplier, contactName: 'Kamal Silva', phone: '0771234567', email: mail('c2') }).expect(201)).body;
    expect(second.isPrimary).toBe(false);
    await admin.patch(`${api}/contacts/${second.id}/primary`).expect(200);
    const all = (await admin.get(`${api}/suppliers/${ids.supplier}/contacts`).expect(200)).body;
    expect(all.filter((c: any) => c.isPrimary).map((c: any) => c.id)).toEqual([second.id]);
    expect((await admin.get(`${api}/suppliers/${ids.supplier}`)).body.firstName).toBe('Kamal');
    await admin.delete(`${api}/contacts/${second.id}`).expect(409);
    await admin.delete(`${api}/contacts/${all.find((c: any) => !c.isPrimary).id}`).expect(200);
  });

  it('contracts and agreed prices', async () => {
    const body = { supplierId: ids.supplier, contractNumber: `CN-${run}`, title: 'Supply', startDate: day(-30), endDate: day(300), paymentTermsDays: 15 };
    await admin.post(`${api}/contracts`).send({ ...body, endDate: day(-40) }).expect(400);
    await admin.post(`${api}/contracts`).send({ ...body, contractValue: -1 }).expect(400);
    ids.contract = (await admin.post(`${api}/contracts`).send(body).expect(201)).body.id;
    await admin.post(`${api}/contracts`).send({ ...body, contractNumber: `CN2-${run}` }).expect(409);
    await admin.put(`${api}/contracts/${ids.contract}/prices/${ids.a}`).send({ unitPrice: 10.5 }).expect(200);
    await admin.put(`${api}/contracts/${ids.contract}/prices/${ids.b}`).send({ unitPrice: 4 }).expect(200);
    const active = await admin.get(`${api}/contracts`).query({ supplierId: ids.supplier, status: 'active' }).expect(200);
    expect(active.body.items[0].prices).toHaveLength(2);
    expect((await admin.get(`${api}/contracts`).query({ supplierId: ids.supplier, status: 'expired' })).body.total).toBe(0);
  });

  it('requisition approval, then a purchase order with backend totals', async () => {
    const pr = (await admin.post(`${api}/requisitions`).send({ productId: ids.b }).expect(201)).body;
    await admin.patch(`${api}/requisitions/${pr.id}/decision`).send({ decision: 'approved' }).expect(200);
    const base = { supplierId: ids.supplier, requisitionId: pr.id, draft: true, items: [{ productId: ids.b, quantity: 20 }] };
    await admin.post(`${api}/purchase-orders`).send({ ...base, totalAmount: 1 }).expect(400);
    await admin.post(`${api}/purchase-orders`).send({ ...base, items: [{ productId: ids.b, quantity: 0 }] }).expect(400);
    let po = (await admin.post(`${api}/purchase-orders`).send(base).expect(201)).body;
    ids.po = po.id;
    expect(po.totalAmount).toBe(80);
    expect(po.createdBy).toBe(adminId);
    po = (await admin.post(`${api}/purchase-orders/${po.id}/items`).send({ productId: ids.a, quantity: 4 }).expect(201)).body;
    expect(po.totalAmount).toBe(122);
    const lineA = po.items.find((i: any) => i.productId === ids.a).id;
    po = (await admin.patch(`${api}/purchase-orders/${po.id}/items/${lineA}`).send({ quantity: 2 }).expect(200)).body;
    expect(po.totalAmount).toBe(101);
    po = (await admin.patch(`${api}/purchase-orders/${po.id}/status`).send({ status: 'issued' }).expect(200)).body;
    expect(po.goodsFlow.map((f: any) => f.status)).toEqual(['in_transit', 'in_transit']);
    await admin.post(`${api}/purchase-orders/${po.id}/items`).send({ productId: ids.a, quantity: 1 }).expect(400);
    await admin.delete(`${api}/suppliers/${ids.supplier}`).expect(409);
    await admin.delete(`${api}/contracts/${ids.contract}`).expect(409);
  });

  it('goods receipt adds accepted units to stock exactly once', async () => {
    const po = (await admin.get(`${api}/purchase-orders/${ids.po}`)).body;
    const [b, a] = po.items;
    const body = {
      purchaseOrderId: ids.po, warehouseId: ids.warehouse, receivedDate: day(), receivedBy: adminId, invoiceAmount: 80,
      items: [{ purchaseOrderItemId: b.id, acceptedQuantity: 18, receivedQuantity: 20 }, { purchaseOrderItemId: a.id, acceptedQuantity: 0 }],
    };
    await admin.post(`${api}/goods-receipts`).send(body).expect(400); // not arrived yet
    for (const flow of po.goodsFlow) {
      await admin.patch(`/api/inventory/goods-flow/${flow.id}/status`).send({ status: 'received' }).expect(200);
      await admin.patch(`/api/inventory/goods-flow/${flow.id}/status`).send({ status: 'available' }).expect(400);
    }
    await admin.patch(`${api}/purchase-orders/${ids.po}/status`).send({ status: 'cancelled' }).expect(400);
    await admin.post(`${api}/goods-receipts`).send({ ...body, items: [{ purchaseOrderItemId: b.id, acceptedQuantity: 21 }, body.items[1]] }).expect(400);
    await admin.post(`${api}/goods-receipts`).send({ ...body, items: undefined, acceptedQuantity: 5 }).expect(400); // ambiguous split
    const voided = (await admin.post(`${api}/goods-receipts`).send(body).expect(201)).body;
    await admin.post(`${api}/goods-receipts`).send(body).expect(409);
    await admin.post(`${api}/goods-receipts/${voided.id}/void`).send({ reason: 'Wrong invoice' }).expect(201);
    const grn = (await admin.post(`${api}/goods-receipts`).send(body).expect(201)).body;
    expect(grn.items[0].rejectedQuantity + grn.items[1].rejectedQuantity).toBe(2);
    expect(await stock(ids.b)).toBe(0);
    const results = await Promise.all([1, 2].map(() => admin.post(`${api}/goods-receipts/${grn.id}/confirm`)));
    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
    expect(await stock(ids.b)).toBe(18);
    expect(await stock(ids.a)).toBe(0);
    const tx = await db.query('SELECT quantity FROM stock_transactions WHERE item_id IN (?, ?)', [ids.a, ids.b]);
    expect(tx).toEqual([{ quantity: 18 }]);
    expect((await admin.get(`${api}/purchase-orders/${ids.po}`)).body.status).toBe('received');
    expect((await admin.get(`${api}/purchase-orders/${ids.po}/goods-receipts`)).body).toHaveLength(2);
  });

  it('payment note: only super admin pays, which closes the order', async () => {
    const note = (await admin.get(`${api}/payment-notes`).query({ supplierId: ids.supplier })).body.items[0];
    expect(note).toMatchObject({ amount: 80, dueOn: day(15), status: 'sent' });
    await admin.patch(`${api}/payment-notes/${note.id}/pay`).expect(403);
    await boss.patch(`${api}/payment-notes/${note.id}/pay`).expect(200);
    await boss.patch(`${api}/payment-notes/${note.id}/pay`).expect(400);
    expect((await admin.get(`${api}/purchase-orders/${ids.po}`)).body.status).toBe('closed');
  });

  it('performance evaluation is computed from deliveries', async () => {
    const period = { periodStart: day(-5), periodEnd: day() };
    const made = (await admin.post(`${api}/performance`).send({ supplierId: ids.supplier, ...period, comments: 'ok' }).expect(201)).body;
    expect(made.qualityPerformance).toBe(81.8);
    expect(made.deliveryPerformance).toBe(100);
    await admin.post(`${api}/performance`).send({ supplierId: ids.supplier, ...period }).expect(409);
    await admin.patch(`${api}/performance/${made.id}`).send({ ...period, responsiveness: 90 }).expect(200);
    await admin.patch(`${api}/performance/${made.id}`).send({ ...period, responsiveness: 101 }).expect(400);
    const summary = (await admin.get(`${api}/performance/supplier/${ids.supplier}`).expect(200)).body;
    expect(summary.averageRating).toBe(made.rating);
    await admin.delete(`${api}/performance/${made.id}`).expect(200);
    expect((await admin.get(`${api}/deliveries`)).body.length).toBeGreaterThan(0);
  });

  it('cancelling an issued order removes the expected delivery and re-opens nothing else', async () => {
    const po = (await admin.post(`${api}/purchase-orders`).send({ supplierId: ids.supplier, items: [{ productId: ids.a, quantity: 3 }] }).expect(201)).body;
    const cancelled = (await admin.patch(`${api}/purchase-orders/${po.id}/status`).send({ status: 'cancelled' }).expect(200)).body;
    expect(cancelled).toMatchObject({ status: 'cancelled', goodsFlow: [] });
    await admin.delete(`/api/inventory/items/${ids.a}`).expect(409);
    await admin.get(`${api}/receivers`).expect(200);
  });
});
