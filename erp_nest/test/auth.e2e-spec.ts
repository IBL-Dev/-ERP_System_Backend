import { Test } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/app.setup.js';
import { AuthService } from './../src/modules/auth/auth.service.js';

/**
 * End-to-end tests for Phase 2 (authentication).
 * They run against the REAL MySQL database from .env (migrations must have
 * been run). Everything they create uses an "@e2e.test" email and is deleted
 * again at the end.
 */
const PASSWORD = 'Passw0rd!test';
const EMAIL_DOMAIN = '@e2e.test';

const email = (name: string) => `${name}${EMAIL_DOMAIN}`;

async function createApp() {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication();
  const { store } = setupApp(app);
  await app.init();
  return { app, store, http: app.getHttpServer() };
}

type TestApp = Awaited<ReturnType<typeof createApp>>;

async function closeApp({ app, store }: TestApp) {
  store.close();
  await app.close();
}

let seed: TestApp;
let dataSource: DataSource;
const roleIds: Record<string, number> = {};
let departmentId: number;

async function seedUser(name: string, role: string, isActive = true) {
  const hash = await bcrypt.hash(PASSWORD, 4); // low cost: tests only
  const [existing] = await dataSource.query(
    'SELECT id FROM users WHERE email = ?',
    [email(name)],
  );
  if (existing) return;
  const result = await dataSource.query(
    'INSERT INTO users (email, password_hash, role_id, is_active) VALUES (?, ?, ?, ?)',
    [email(name), hash, roleIds[role], isActive ? 1 : 0],
  );
  await dataSource.query(
    'INSERT INTO user_profiles (user_id, first_name, last_name, phone, department_id, hire_date) VALUES (?, ?, ?, ?, ?, ?)',
    [result.insertId, name, 'Tester', '0771234567', departmentId, '2024-01-15'],
  );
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
  await dataSource.query('DELETE FROM departments WHERE name = ?', [
    'E2E Department',
  ]);
}

beforeAll(async () => {
  seed = await createApp();
  dataSource = seed.app.get(DataSource);
  await cleanup(); // leftovers of an interrupted earlier run

  const roles: { id: number; name: string }[] = await dataSource.query(
    'SELECT id, name FROM roles',
  );
  for (const role of roles) roleIds[role.name] = role.id;
  expect(Object.keys(roleIds).sort()).toEqual(
    ['Hr_executive', 'Hr_manager', 'admin', 'super_admin'].sort(),
  );

  const dept = await dataSource.query(
    'INSERT INTO departments (name) VALUES (?)',
    ['E2E Department'],
  );
  departmentId = dept.insertId;

  await seedUser('super', 'super_admin');
  await seedUser('admin', 'admin');
  await seedUser('hrmanager', 'Hr_manager');
  await seedUser('hrexec', 'Hr_executive');
  await seedUser('inactive', 'Hr_executive', false);
  await seedUser('lifecycle', 'Hr_executive');
  await seedUser('midsession', 'Hr_executive');
});

afterAll(async () => {
  await cleanup();
  await closeApp(seed);
});

const login = (app: TestApp, who: string, password = PASSWORD) =>
  request(app.http)
    .post('/api/auth/login')
    .send({ email: email(who), password });

const loggedInAgent = async (app: TestApp, who: string) => {
  const agent = request.agent(app.http);
  await agent
    .post('/api/auth/login')
    .send({ email: email(who), password: PASSWORD })
    .expect(200);
  return agent;
};

describe('Login', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(() => closeApp(app));

  it('logs in with valid credentials and returns the user without password_hash', async () => {
    const res = await login(app, 'lifecycle').expect(200);
    expect(res.body.user).toMatchObject({
      email: email('lifecycle'),
      isActive: true,
      role: { name: 'Hr_executive' },
      firstName: 'lifecycle',
      lastName: 'Tester',
      phone: '0771234567',
      department: { id: departmentId, name: 'E2E Department' },
      hireDate: '2024-01-15',
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash|\$2[aby]\$/i);
  });

  it('updates last_login_at', async () => {
    await login(app, 'lifecycle').expect(200);
    const [row] = await dataSource.query(
      'SELECT last_login_at FROM users WHERE email = ?',
      [email('lifecycle')],
    );
    expect(row.last_login_at).not.toBeNull();
  });

  it('rejects a wrong password and an unknown email with the same generic message', async () => {
    const wrongPassword = await login(
      app,
      'lifecycle',
      'WrongPassword1',
    ).expect(401);
    const unknownEmail = await login(app, 'nobody').expect(401);
    expect(wrongPassword.body.message).toBe('Invalid email or password');
    expect(unknownEmail.body.message).toBe('Invalid email or password');
    expect(wrongPassword.headers['set-cookie']).toBeUndefined();
  });

  it('rejects login of an inactive user', async () => {
    const res = await login(app, 'inactive').expect(403);
    expect(res.body.message).toMatch(/inactive/i);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('rejects invalid input and unknown fields', async () => {
    await request(app.http).post('/api/auth/login').send({}).expect(400);
    await request(app.http)
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: 'x' })
      .expect(400);
    await request(app.http)
      .post('/api/auth/login')
      .send({ email: email('lifecycle'), password: PASSWORD, isAdmin: true })
      .expect(400);
  });
});

// A second application instance, because the login rate limit (10 per minute
// per IP) is counted per instance and these tests log in several times.
describe('Session and logout', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(() => closeApp(app));

  it('creates a server-side session with an HttpOnly cookie that stores only the user id', async () => {
    const res = await login(app, 'lifecycle').expect(200);
    const cookie = (res.headers['set-cookie'] as unknown as string[])[0];
    expect(cookie).toMatch(/^erp\.sid=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const [user] = await dataSource.query(
      'SELECT id FROM users WHERE email = ?',
      [email('lifecycle')],
    );
    const rows = await dataSource.query(
      'SELECT data FROM sessions WHERE data LIKE ?',
      [`%"userId":${user.id}}%`],
    );
    expect(rows.length).toBeGreaterThan(0);
    const data = JSON.parse(rows[0].data);
    expect(Object.keys(data).sort()).toEqual(['cookie', 'userId']);
  });

  it('issues a new session id on every login (no session fixation)', async () => {
    const first = await login(app, 'lifecycle').expect(200);
    const second = await login(app, 'lifecycle').expect(200);
    const idOf = (r: request.Response) =>
      (r.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    expect(idOf(first)).not.toBe(idOf(second));
  });

  it('keeps the user logged in across requests and across a server restart', async () => {
    const loginRes = await login(app, 'lifecycle').expect(200);
    const cookie = (
      loginRes.headers['set-cookie'] as unknown as string[]
    )[0].split(';')[0];

    for (let i = 0; i < 2; i++) {
      const me = await request(app.http)
        .get('/api/auth/me')
        .set('Cookie', cookie)
        .expect(200);
      expect(me.body.user.email).toBe(email('lifecycle'));
    }

    // "Restart": a brand new application instance using the same database.
    const restarted = await createApp();
    try {
      const me = await request(restarted.http)
        .get('/api/auth/me')
        .set('Cookie', cookie)
        .expect(200);
      expect(me.body.user.email).toBe(email('lifecycle'));
    } finally {
      await closeApp(restarted);
    }
  });

  it('logs out: destroys the session, clears the cookie and blocks further access', async () => {
    const agent = await loggedInAgent(app, 'lifecycle');
    const res = await agent.post('/api/auth/logout').expect(200);
    expect(res.body.message).toBe('Logout successful');
    expect((res.headers['set-cookie'] as unknown as string[])[0]).toMatch(
      /erp\.sid=;.*(Expires=Thu, 01 Jan 1970|Max-Age=0)/i,
    );
    await agent.get('/api/auth/me').expect(401);
  });

  it('logout without a session is harmless', async () => {
    await request(app.http).post('/api/auth/logout').expect(200);
  });

  it('rejects unauthenticated access to protected routes', async () => {
    await request(app.http).get('/api/auth/me').expect(401);
    await request(app.http)
      .post('/api/auth/register')
      .send({ email: email('x') })
      .expect(401);
  });

  it('rejects a forged / unknown session cookie', async () => {
    await request(app.http)
      .get('/api/auth/me')
      .set('Cookie', 'erp.sid=s%3Aforged.abc')
      .expect(401);
  });

  it('ends access immediately when the account is deactivated mid-session', async () => {
    const agent = await loggedInAgent(app, 'midsession');
    await agent.get('/api/auth/me').expect(200);
    await dataSource.query('UPDATE users SET is_active = 0 WHERE email = ?', [
      email('midsession'),
    ]);
    await agent.get('/api/auth/me').expect(401);
    await dataSource.query('UPDATE users SET is_active = 1 WHERE email = ?', [
      email('midsession'),
    ]);
  });

  it('returns the same error shape for every error', async () => {
    const res = await request(app.http).get('/api/auth/me').expect(401);
    expect(Object.keys(res.body).sort()).toEqual(
      ['error', 'message', 'path', 'statusCode', 'timestamp'].sort(),
    );
    const malformed = await request(app.http)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{bad json')
      .expect(400);
    expect(malformed.body.statusCode).toBe(400);
  });
});

describe('Registration and role-based access', () => {
  let app: TestApp;
  let superAgent: ReturnType<typeof request.agent>;
  let adminAgent: ReturnType<typeof request.agent>;
  let hrManagerAgent: ReturnType<typeof request.agent>;
  let hrExecAgent: ReturnType<typeof request.agent>;

  beforeAll(async () => {
    app = await createApp();
    superAgent = await loggedInAgent(app, 'super');
    adminAgent = await loggedInAgent(app, 'admin');
    hrManagerAgent = await loggedInAgent(app, 'hrmanager');
    hrExecAgent = await loggedInAgent(app, 'hrexec');
  });
  afterAll(() => closeApp(app));

  const newUser = (name: string, role: string, extra = {}) => ({
    email: email(name),
    password: PASSWORD,
    firstName: 'New',
    lastName: 'User',
    phone: '+94 77 123 4567',
    departmentId,
    roleId: roleIds[role],
    hireDate: '2025-03-01',
    ...extra,
  });

  it('lets a super_admin create a user with profile, created_by and a bcrypt hash', async () => {
    const res = await superAgent
      .post('/api/auth/register')
      .send(newUser('created1', 'Hr_manager'))
      .expect(201);

    expect(res.body.user).toMatchObject({
      email: email('created1'),
      role: { name: 'Hr_manager' },
      firstName: 'New',
      lastName: 'User',
      department: { id: departmentId },
      hireDate: '2025-03-01',
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash|\$2[aby]\$/i);

    const [row] = await dataSource.query(
      `SELECT u.password_hash, u.created_by, a.email AS creator
         FROM users u JOIN users a ON a.id = u.created_by WHERE u.email = ?`,
      [email('created1')],
    );
    expect(row.creator).toBe(email('super'));
    expect(row.password_hash).not.toContain(PASSWORD);
    expect(row.password_hash).toMatch(/^\$2[aby]\$12\$/);
    expect(await bcrypt.compare(PASSWORD, row.password_hash)).toBe(true);
    expect(await bcrypt.compare('wrong', row.password_hash)).toBe(false);

    // The new account can log in.
    await login(app, 'created1').expect(200);
  });

  it('lets an admin create HR users', async () => {
    await adminAgent
      .post('/api/auth/register')
      .send(newUser('created2', 'Hr_executive'))
      .expect(201);
    await adminAgent
      .post('/api/auth/register')
      .send(
        newUser('created3', 'Hr_manager', {
          phone: undefined,
          departmentId: undefined,
          hireDate: undefined,
        }),
      )
      .expect(201);
  });

  it('lets only a super_admin create admin and super_admin accounts', async () => {
    for (const role of ['admin', 'super_admin']) {
      const res = await adminAgent
        .post('/api/auth/register')
        .send(newUser(`escalate-${role}`, role))
        .expect(403);
      expect(res.body.message).toMatch(/super_admin/);
    }
    await superAgent
      .post('/api/auth/register')
      .send(newUser('created-admin', 'admin'))
      .expect(201);
    const [none] = await dataSource.query(
      'SELECT COUNT(*) AS n FROM users WHERE email LIKE ?',
      ['escalate-%'],
    );
    expect(Number(none.n)).toBe(0);
  });

  it('rejects registration by HR roles', async () => {
    await hrManagerAgent
      .post('/api/auth/register')
      .send(newUser('nope1', 'Hr_executive'))
      .expect(403);
    await hrExecAgent
      .post('/api/auth/register')
      .send(newUser('nope2', 'Hr_executive'))
      .expect(403);
    const [none] = await dataSource.query(
      'SELECT COUNT(*) AS n FROM users WHERE email IN (?, ?)',
      [email('nope1'), email('nope2')],
    );
    expect(Number(none.n)).toBe(0);
  });

  it('rejects a duplicate email (also when only the case differs)', async () => {
    await superAgent
      .post('/api/auth/register')
      .send(newUser('created1', 'Hr_manager'))
      .expect(409);
    await superAgent
      .post('/api/auth/register')
      .send(newUser('CREATED1', 'Hr_manager'))
      .expect(409);
  });

  it('validates roleId, departmentId and the other fields', async () => {
    const post = (body: object) =>
      superAgent.post('/api/auth/register').send(body);
    await post(newUser('v1', 'admin', { roleId: 99999 })).expect(400);
    await post(newUser('v2', 'Hr_manager', { departmentId: 99999 })).expect(
      400,
    );
    await post(newUser('v3', 'Hr_manager', { password: 'short' })).expect(400);
    await post(newUser('v4', 'Hr_manager', { email: 'bad' })).expect(400);
    await post(newUser('v5', 'Hr_manager', { hireDate: '2025-02-30' })).expect(
      400,
    );
    await post(
      newUser('v6', 'Hr_manager', { roleId: String(roleIds.Hr_manager) }),
    ).expect(400);
    await post(newUser('v7', 'Hr_manager', { createdBy: 1 })).expect(400);
    await post(newUser('v8', 'Hr_manager', { isActive: false })).expect(400);
    const [none] = await dataSource.query(
      'SELECT COUNT(*) AS n FROM users WHERE email LIKE ?',
      ['v_@e2e.test'],
    );
    expect(Number(none.n)).toBe(0);
  });

  it('rolls back the user when the profile cannot be saved (transaction)', async () => {
    const authService = app.app.get(AuthService);
    await expect(
      authService.register(
        {
          ...newUser('rollback', 'Hr_executive'),
          firstName: 'x'.repeat(300), // too long for the column, bypasses the DTO
        },
        { id: 1, email: 'a', role: 'super_admin' as never },
      ),
    ).rejects.toThrow();
    const [none] = await dataSource.query(
      'SELECT COUNT(*) AS n FROM users WHERE email = ?',
      [email('rollback')],
    );
    expect(Number(none.n)).toBe(0);
  });

  it('never returns the password hash from /me', async () => {
    const res = await hrManagerAgent.get('/api/auth/me').expect(200);
    expect(res.body.user.role.name).toBe('Hr_manager');
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);
  });
});

describe('Rate limiting', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(() => closeApp(app));

  it('returns 429 after too many login attempts', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      statuses.push((await login(app, 'lifecycle', 'WrongPassword1')).status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses.slice(10)).toEqual([429, 429]);

    const limited = await login(app, 'lifecycle', 'WrongPassword1');
    expect(limited.body.statusCode).toBe(429);
    expect(limited.body.message).toBe(
      'Too many requests. Please try again later.',
    );
  });
});
