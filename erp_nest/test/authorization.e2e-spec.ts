import { Test } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/app.setup.js';

/**
 * End-to-end tests for Phase 3 (authorization). They run against the REAL
 * MySQL database from .env (migrations run, Administration department
 * present). Everything they create uses an "@authz.test" email or an
 * "E2E_" role name and is deleted again at the end.
 *
 * The HR business endpoints (employee, attendance, shift, ...) do not exist
 * yet, so they cannot be tested here; only the Phase 3 endpoints and the
 * existing POST /api/auth/register rule are covered.
 */
const PASSWORD = 'Passw0rd!test';
const EMAIL_DOMAIN = '@authz.test';
const ROLE_PREFIX = 'E2E_';
const ADMIN_DEPARTMENT_ID = Number(process.env.ADMIN_DEPARTMENT_ID ?? 1);

const email = (name: string) => `${name}${EMAIL_DOMAIN}`;

type TestApp = Awaited<ReturnType<typeof createApp>>;

// `seed` is only used for direct database access. Each describe block gets a
// fresh `app`, because the rate limiter (20 requests/minute) is kept per app
// instance and one app would run into HTTP 429.
let seed: TestApp;
let app: TestApp;
let dataSource: DataSource;
const roleIds: Record<string, number> = {};

async function createApp() {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const nest = moduleRef.createNestApplication();
  const { store } = setupApp(nest);
  await nest.init();
  return { nest, store, http: nest.getHttpServer() };
}

async function seedUser(name: string, role: string) {
  const hash = await bcrypt.hash(PASSWORD, 4); // low cost: tests only
  const result = await dataSource.query(
    'INSERT INTO users (email, password_hash, role_id, is_active) VALUES (?, ?, ?, 1)',
    [email(name), hash, roleIds[role]],
  );
  await dataSource.query(
    'INSERT INTO user_profiles (user_id, first_name, last_name, phone, hire_date) VALUES (?, ?, ?, ?, ?)',
    [result.insertId, name, 'Tester', '0771234567', '2024-01-15'],
  );
  return result.insertId as number;
}

async function cleanup() {
  const users: { id: number }[] = await dataSource.query(
    'SELECT id FROM users WHERE email LIKE ?',
    [`%${EMAIL_DOMAIN}`],
  );
  for (const { id } of users) {
    await dataSource.query('DELETE FROM sessions WHERE data LIKE ?', [
      `%"userId":${id}}%`,
    ]);
  }
  // Accounts created by other test accounts first (self-referencing FK).
  await dataSource.query(
    'DELETE FROM users WHERE email LIKE ? AND created_by IS NOT NULL',
    [`%${EMAIL_DOMAIN}`],
  );
  await dataSource.query('DELETE FROM users WHERE email LIKE ?', [
    `%${EMAIL_DOMAIN}`,
  ]);
  await dataSource.query('DELETE FROM roles WHERE name LIKE ?', [
    `${ROLE_PREFIX}%`,
  ]);
}

const agents = new Map<string, ReturnType<typeof request.agent>>();

/** Logs in once per user and per describe block. */
const loggedIn = async (who: string) => {
  const cached = agents.get(who);
  if (cached) return cached;
  const agent = request.agent(app.http);
  await agent
    .post('/api/auth/login')
    .send({ email: email(who), password: PASSWORD })
    .expect(200);
  agents.set(who, agent);
  return agent;
};

/** Call inside a describe block to get its own app (and rate limit). */
function useFreshApp() {
  beforeAll(async () => {
    agents.clear();
    app = await createApp();
  });
  afterAll(async () => {
    app.store.close();
    await app.nest.close();
  });
}

let adminTargetId: number;
let superId: number;
let hrManagerId: number;

beforeAll(async () => {
  seed = await createApp();
  dataSource = seed.nest.get(DataSource);
  await cleanup(); // leftovers of an interrupted earlier run

  const roles: { id: number; name: string }[] = await dataSource.query(
    'SELECT id, name FROM roles',
  );
  for (const role of roles) roleIds[role.name] = role.id;

  superId = await seedUser('super', 'super_admin');
  await seedUser('admin', 'admin');
  hrManagerId = await seedUser('hrmanager', 'Hr_manager');
  await seedUser('hrexec', 'Hr_executive');
  adminTargetId = await seedUser('target_admin', 'admin');
});

afterAll(async () => {
  await cleanup();
  seed.store.close();
  await seed.nest.close();
});

const newAdminBody = (name: string) => ({
  email: email(name),
  password: PASSWORD,
  firstName: 'New',
  lastName: 'Admin',
  phone: '0779876543',
  hireDate: '2025-02-01',
});

describe('Unauthenticated requests get 401', () => {
  useFreshApp();

  it('POST /api/admins', () =>
    request(app.http).post('/api/admins').send({}).expect(401));
  it('PATCH /api/admins/:id', () =>
    request(app.http).patch('/api/admins/1').send({}).expect(401));
  it('POST /api/roles', () =>
    request(app.http).post('/api/roles').send({}).expect(401));
  it('GET /api/admins', () => request(app.http).get('/api/admins').expect(401));
  it('GET /api/departments', () =>
    request(app.http).get('/api/departments').expect(401));
});

describe('Users without permission get 403 on Super Admin endpoints', () => {
  useFreshApp();

  for (const who of ['admin', 'hrmanager', 'hrexec']) {
    it(`${who} cannot create an admin`, async () => {
      const agent = await loggedIn(who);
      await agent
        .post('/api/admins')
        .send(newAdminBody(`denied_${who}`))
        .expect(403);
    });

    it(`${who} cannot update an admin profile`, async () => {
      const agent = await loggedIn(who);
      await agent
        .patch(`/api/admins/${adminTargetId}`)
        .send({ firstName: 'Hacked' })
        .expect(403);
    });

    it(`${who} cannot create a role`, async () => {
      const agent = await loggedIn(who);
      await agent
        .post('/api/roles')
        .send({ name: `${ROLE_PREFIX}denied_${who}` })
        .expect(403);
    });
  }

  it('hrmanager and hrexec cannot list admins', async () => {
    for (const who of ['hrmanager', 'hrexec']) {
      const agent = await loggedIn(who);
      await agent.get('/api/admins').expect(403);
    }
  });

  it('hrmanager and hrexec can read, but not create, departments', async () => {
    for (const who of ['hrmanager', 'hrexec']) {
      const agent = await loggedIn(who);
      await agent.get('/api/departments').expect(200);
      await agent.post('/api/departments').send({ name: 'E2E_x' }).expect(403);
    }
  });

  it('admin cannot list admin accounts but can list departments', async () => {
    const agent = await loggedIn('admin');
    await agent.get('/api/admins').expect(403);
    const res = await agent.get('/api/departments').expect(200);
    expect(res.body.departments.length).toBeGreaterThan(0);
  });

  it('admin cannot create an admin through the existing register endpoint either', async () => {
    const agent = await loggedIn('admin');
    await agent
      .post('/api/auth/register')
      .send({ ...newAdminBody('via_register'), roleId: roleIds.admin })
      .expect(403);
  });

  it('nothing was created by the rejected requests', async () => {
    const rows = await dataSource.query(
      'SELECT id FROM users WHERE email LIKE ? OR email LIKE ?',
      [email('denied_%'), email('via_register')],
    );
    expect(rows).toHaveLength(0);
  });
});

describe('Super Admin: create admin account', () => {
  useFreshApp();

  it('creates an admin in the Administration department', async () => {
    const agent = await loggedIn('super');
    const res = await agent
      .post('/api/admins')
      .send(newAdminBody('created_admin'))
      .expect(201);

    expect(res.body.user).toMatchObject({
      email: email('created_admin'),
      isActive: true,
      role: { name: 'admin' },
      department: { id: ADMIN_DEPARTMENT_ID },
    });
    expect(res.body.user).not.toHaveProperty('passwordHash');

    const [row] = await dataSource.query(
      'SELECT created_by, password_hash FROM users WHERE id = ?',
      [res.body.user.id],
    );
    expect(row.created_by).toBe(superId);
    expect(row.password_hash).not.toBe(PASSWORD);
    expect(row.password_hash).toMatch(/^\$2[aby]\$/);

    // The new admin can log in and is an admin (403 on Super Admin routes).
    const newAdmin = request.agent(app.http);
    await newAdmin
      .post('/api/auth/login')
      .send({ email: email('created_admin'), password: PASSWORD })
      .expect(200);
    await newAdmin.post('/api/roles').send({ name: 'E2E_x' }).expect(403);
  });

  it('rejects a duplicate email with 409', async () => {
    const agent = await loggedIn('super');
    await agent
      .post('/api/admins')
      .send(newAdminBody('created_admin'))
      .expect(409);
  });

  it('does not let the client choose the role or the department', async () => {
    const agent = await loggedIn('super');
    await agent
      .post('/api/admins')
      .send({ ...newAdminBody('sneaky1'), roleId: roleIds.super_admin })
      .expect(400);
    await agent
      .post('/api/admins')
      .send({ ...newAdminBody('sneaky2'), departmentId: 2 })
      .expect(400);
  });

  it('validates the body', async () => {
    const agent = await loggedIn('super');
    await agent
      .post('/api/admins')
      .send({ ...newAdminBody('bad'), password: 'short' })
      .expect(400);
  });
});

describe('Super Admin: list admin accounts', () => {
  useFreshApp();

  it('returns admin accounts only, without secrets', async () => {
    const agent = await loggedIn('super');
    const res = await agent.get('/api/admins').expect(200);
    const admins: { email: string; role: { name: string } }[] =
      res.body.admins;
    expect(admins.length).toBeGreaterThan(0);
    expect(admins.every((a) => a.role.name === 'admin')).toBe(true);
    expect(admins.some((a) => a.email === email('super'))).toBe(false);
    expect(admins.some((a) => a.email === email('target_admin'))).toBe(true);
    expect(JSON.stringify(admins)).not.toContain('password');
  });

  it('lets the super admin read the departments for the picker', async () => {
    const agent = await loggedIn('super');
    const res = await agent.get('/api/departments').expect(200);
    expect(res.body.departments).toContainEqual(
      expect.objectContaining({ id: ADMIN_DEPARTMENT_ID }),
    );
  });
});

describe('Super Admin: update admin profile', () => {
  useFreshApp();

  it('updates profile fields and the active status', async () => {
    const agent = await loggedIn('super');
    const res = await agent
      .patch(`/api/admins/${adminTargetId}`)
      .send({
        firstName: 'Updated',
        lastName: 'Name',
        phone: '0771111111',
        hireDate: '2023-05-05',
        departmentId: ADMIN_DEPARTMENT_ID,
      })
      .expect(200);
    expect(res.body.user).toMatchObject({
      id: adminTargetId,
      firstName: 'Updated',
      lastName: 'Name',
      phone: '0771111111',
      hireDate: '2023-05-05',
      role: { name: 'admin' },
    });

    const off = await agent
      .patch(`/api/admins/${adminTargetId}`)
      .send({ isActive: false })
      .expect(200);
    expect(off.body.user.isActive).toBe(false);
    // A deactivated admin can no longer log in.
    await request(app.http)
      .post('/api/auth/login')
      .send({ email: email('target_admin'), password: PASSWORD })
      .expect(403);
  });

  it('cannot change the password, email or role', async () => {
    const agent = await loggedIn('super');
    for (const body of [
      { password: 'NewPassw0rd!' },
      { email: email('other') },
      { roleId: roleIds.super_admin },
    ]) {
      await agent.patch(`/api/admins/${adminTargetId}`).send(body).expect(400);
    }
  });

  it('cannot change a super_admin account', async () => {
    const agent = await loggedIn('super');
    await agent
      .patch(`/api/admins/${superId}`)
      .send({ firstName: 'Nope' })
      .expect(403);
  });

  it('cannot change a user that is not an admin', async () => {
    const agent = await loggedIn('super');
    await agent
      .patch(`/api/admins/${hrManagerId}`)
      .send({ firstName: 'Nope' })
      .expect(404);
  });

  it('validates the target, the department and the body', async () => {
    const agent = await loggedIn('super');
    await agent.patch('/api/admins/999999').send({ firstName: 'X' }).expect(404);
    await agent
      .patch(`/api/admins/${adminTargetId}`)
      .send({ departmentId: 999999 })
      .expect(400);
    await agent.patch(`/api/admins/${adminTargetId}`).send({}).expect(400);
    await agent.patch('/api/admins/abc').send({ firstName: 'X' }).expect(400);
  });
});

describe('Super Admin: create role (HR10)', () => {
  useFreshApp();

  it('creates a role, rejects duplicates and system role names', async () => {
    const agent = await loggedIn('super');
    const name = `${ROLE_PREFIX}Sales_Lead`;

    const res = await agent.post('/api/roles').send({ name }).expect(201);
    expect(res.body.role).toMatchObject({ name });

    await agent.post('/api/roles').send({ name }).expect(409);
    await agent
      .post('/api/roles')
      .send({ name: name.toUpperCase() })
      .expect(409);
    for (const system of ['super_admin', 'admin', 'Hr_manager', 'Hr_executive']) {
      await agent.post('/api/roles').send({ name: system }).expect(409);
    }
    await agent.post('/api/roles').send({ name: 'ADMIN' }).expect(409);
  });

  it('validates the name', async () => {
    const agent = await loggedIn('super');
    for (const name of ['', 'a', 'has space', '1starts_with_digit']) {
      await agent.post('/api/roles').send({ name }).expect(400);
    }
    await agent.post('/api/roles').send({}).expect(400);
  });

});

describe('A newly created role', () => {
  useFreshApp();

  it('gets no privileges', async () => {
    const superAgent = await loggedIn('super');
    const role = await superAgent
      .post('/api/roles')
      .send({ name: `${ROLE_PREFIX}No_Access` })
      .expect(201);

    // Register a user with the new role (allowed: it is not a privileged role).
    await superAgent
      .post('/api/auth/register')
      .send({
        email: email('new_role_user'),
        password: PASSWORD,
        firstName: 'New',
        lastName: 'Role',
        roleId: role.body.role.id,
      })
      .expect(201);

    const agent = await loggedIn('new_role_user');
    await agent.post('/api/admins').send(newAdminBody('x1')).expect(403);
    await agent.post('/api/roles').send({ name: 'E2E_y' }).expect(403);
  });
});
