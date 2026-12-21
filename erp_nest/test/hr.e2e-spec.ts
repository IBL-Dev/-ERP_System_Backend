import { Test } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/app.setup.js';

/**
 * End-to-end tests for the Phase 5 HR APIs. They run against the REAL MySQL
 * database from .env (all migrations applied). Everything they create uses an
 * "@hr.test" email or an "E2E_HR_" name and is removed again at the end.
 * Payroll has no write API, so one payroll row is inserted by SQL for the
 * read-only tests.
 */
const PASSWORD = 'Passw0rd!test';
const DOMAIN = '@hr.test';
const PREFIX = 'E2E_HR_';
const email = (name: string) => `${name}${DOMAIN}`;

type TestApp = Awaited<ReturnType<typeof createApp>>;
let seed: TestApp;
let app: TestApp;
let db: DataSource;
const roleIds: Record<string, number> = {};
const ids: Record<string, number> = {};
let departmentId: number;
let shiftId: number;

async function createApp() {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const nest = moduleRef.createNestApplication();
  const { store } = setupApp(nest);
  await nest.init();
  return { nest, store, http: nest.getHttpServer() };
}

async function seedUser(name: string, role: string, managerId?: number) {
  const hash = await bcrypt.hash(PASSWORD, 4);
  const result = await db.query(
    'INSERT INTO users (email, password_hash, role_id, is_active) VALUES (?, ?, ?, 1)',
    [email(name), hash, roleIds[role]],
  );
  await db.query(
    `INSERT INTO user_profiles (user_id, first_name, last_name, department_id, reporting_manager_id)
     VALUES (?, ?, 'Tester', ?, ?)`,
    [result.insertId, name, departmentId, managerId ?? null],
  );
  ids[name] = result.insertId as number;
}

async function cleanup() {
  const users: { id: number }[] = await db.query(
    'SELECT id FROM users WHERE email LIKE ?',
    [`%${DOMAIN}`],
  );
  for (const { id } of users) {
    await db.query('DELETE FROM sessions WHERE data LIKE ?', [`%"userId":${id}}%`]);
  }
  // Accounts created through the API point at their creator: delete them first.
  await db.query('DELETE FROM users WHERE email LIKE ? AND created_by IS NOT NULL', [`%${DOMAIN}`]);
  await db.query('DELETE FROM users WHERE email LIKE ?', [`%${DOMAIN}`]);
  await db.query('DELETE FROM trainings WHERE title LIKE ?', [`${PREFIX}%`]);
  await db.query('DELETE FROM work_shifts WHERE name LIKE ?', [`${PREFIX}%`]);
  await db.query('DELETE FROM departments WHERE name LIKE ?', [`${PREFIX}%`]);
}

const agents = new Map<string, ReturnType<typeof request.agent>>();
const loggedIn = async (who: string) => {
  const cached = agents.get(who);
  if (cached) return cached;
  const agent = request.agent(app.http);
  await agent.post('/api/auth/login').send({ email: email(who), password: PASSWORD }).expect(200);
  agents.set(who, agent);
  return agent;
};

/** Own app per describe: the rate limiter (20 requests/minute) is per app. */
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

beforeAll(async () => {
  seed = await createApp();
  db = seed.nest.get(DataSource);
  await cleanup();
  const roles: { id: number; name: string }[] = await db.query('SELECT id, name FROM roles');
  for (const role of roles) roleIds[role.name] = role.id;

  const dept = await db.query('INSERT INTO departments (name) VALUES (?)', [`${PREFIX}Dept`]);
  departmentId = dept.insertId;
  const shift = await db.query(
    "INSERT INTO work_shifts (name, start_time, end_time) VALUES (?, '08:00:00', '16:00:00')",
    [`${PREFIX}Day`],
  );
  shiftId = shift.insertId;

  await seedUser('super', 'super_admin');
  await seedUser('admin', 'admin');
  await seedUser('hrmanager', 'Hr_manager');
  await seedUser('hrexec', 'Hr_executive');
  await seedUser('emp1', 'Hr_executive', ids.hrmanager);
  await seedUser('emp2', 'Hr_executive');
  await db.query(
    `INSERT INTO payroll_records (user_id, period_start, period_end, basic_salary, allowances, deductions, net_salary)
     VALUES (?, '2026-11-01', '2026-11-30', 100000.00, 5000.50, 2000.25, 103000.25)`,
    [ids.emp1],
  );
});

afterAll(async () => {
  await cleanup();
  seed.store.close();
  await seed.nest.close();
});

// ---------------------------------------------------------------------------
describe('Unauthenticated requests get 401', () => {
  useFreshApp();
  for (const path of [
    '/api/employees', '/api/departments', '/api/work-shifts', '/api/attendance',
    '/api/overtime', '/api/leave-requests', '/api/goals', '/api/performance-reviews',
    '/api/trainings', '/api/payroll',
  ]) {
    it(`GET ${path}`, () => request(app.http).get(path).expect(401));
  }
});

// ---------------------------------------------------------------------------
// Authorization matrix: [method, path, roles allowed besides super_admin].
// super_admin is allowed everywhere. 403 = refused by the role guard; any
// other status (400 for an empty body, 404 for a missing id) means the guard
// let the request through.
type Who = 'admin' | 'hrmanager' | 'hrexec';
const A: Who = 'admin';
const M: Who = 'hrmanager';
const E: Who = 'hrexec';
const ROUTES: [string, string, Who[]][] = [
  ['get', '/api/departments', [A, M, E]],
  ['post', '/api/departments', [A]],
  ['patch', '/api/departments/999999', [A]],
  ['delete', '/api/departments/999999', [A]],
  ['get', '/api/work-shifts', [A, M, E]],
  ['post', '/api/work-shifts', [A]],
  ['patch', '/api/work-shifts/999999', [A]],
  ['get', '/api/employees', [A, M, E]],
  ['post', '/api/employees', [A, M, E]],
  ['patch', '/api/employees/999999', [A, M, E]],
  ['get', '/api/attendance', [A, M, E]],
  ['post', '/api/attendance', [A]],
  ['patch', '/api/attendance/999999', [A, M, E]],
  ['get', '/api/overtime', [A, M, E]],
  ['post', '/api/overtime', [A, M, E]],
  ['patch', '/api/overtime/999999', [A, M, E]],
  ['get', '/api/leave-requests', [A, M, E]],
  ['post', '/api/leave-requests', [A, M, E]],
  ['post', '/api/leave-requests/999999/approve', [A, M, E]],
  ['post', '/api/leave-requests/999999/reject', [A, M, E]],
  ['get', '/api/goals', [A, M]],
  ['post', '/api/goals', [A, M]],
  ['patch', '/api/goals/999999/status', [A, M]],
  ['get', '/api/performance-reviews', [A, M]],
  ['post', '/api/performance-reviews', [A, M]],
  ['patch', '/api/performance-reviews/999999', [A, M]],
  ['get', '/api/trainings', [A, M, E]],
  ['post', '/api/trainings', [A, M, E]],
  ['patch', '/api/trainings/999999', [A, M, E]],
  ['get', '/api/payroll', [M, E]],
  ['get', '/api/payroll/employee/999999', [M, E]],
];

const CHUNK = 12;
for (const role of ['super', 'admin', 'hrmanager', 'hrexec'] as const) {
  for (let start = 0; start < ROUTES.length; start += CHUNK) {
    describe(`Authorization matrix: ${role} (routes ${start + 1}-${Math.min(start + CHUNK, ROUTES.length)})`, () => {
      useFreshApp();
      for (const [method, path, allowed] of ROUTES.slice(start, start + CHUNK)) {
        const permitted = role === 'super' || allowed.includes(role);
        it(`${method.toUpperCase()} ${path} -> ${permitted ? 'allowed' : '403'}`, async () => {
          const agent = await loggedIn(role);
          const res = await (agent as unknown as Record<string, (p: string) => request.Test>)[method](path).send({});
          if (permitted) expect(res.status).not.toBe(403);
          else expect(res.status).toBe(403);
          expect(res.status).not.toBe(401);
        });
      }
    });
  }
}

// ---------------------------------------------------------------------------
describe('Payroll is read only', () => {
  useFreshApp();

  it('hr roles read payroll from the database', async () => {
    for (const who of ['hrexec', 'hrmanager']) {
      const agent = await loggedIn(who);
      const list = await agent.get('/api/payroll').expect(200);
      const row = list.body.payroll.find((p: { employee: { id: number } }) => p.employee.id === ids.emp1);
      expect(row).toMatchObject({ basicSalary: 100000, allowances: 5000.5, deductions: 2000.25, netSalary: 103000.25 });
      const byEmployee = await agent.get(`/api/payroll/employee/${ids.emp1}`).expect(200);
      expect(byEmployee.body.payroll).toHaveLength(1);
      await agent.get(`/api/payroll/${row.id}`).expect(200);
      await agent.get(`/api/payroll?employeeId=${ids.emp1}&from=2026-11-15&to=2026-12-15`).expect(200);
    }
  });

  it('has no create, update or delete routes (404)', async () => {
    const agent = await loggedIn('hrexec');
    await agent.post('/api/payroll').send({}).expect(404);
    await agent.patch('/api/payroll/1').send({}).expect(404);
    await agent.delete('/api/payroll/1').expect(404);
  });

  it('admin has no payroll access', async () => {
    const agent = await loggedIn('admin');
    await agent.get('/api/payroll').expect(403);
  });
});

// ---------------------------------------------------------------------------
describe('HR Executive: employees and the Reporting Person', () => {
  useFreshApp();
  let newId: number;
  const body = () => ({
    email: email('newemp'),
    password: PASSWORD,
    firstName: 'New',
    lastName: 'Employee',
    phone: '0771234567',
    hireDate: '2026-01-15',
    roleId: roleIds.Hr_executive,
    departmentId,
    shiftId,
    reportingManagerId: ids.hrmanager,
  });

  it('creates an employee that is saved in the database', async () => {
    const agent = await loggedIn('hrexec');
    const res = await agent.post('/api/employees').send(body()).expect(201);
    newId = res.body.employee.id;
    expect(res.body.employee).toMatchObject({
      email: email('newemp'),
      department: { id: departmentId },
      shift: { id: shiftId },
      reportingManager: { id: ids.hrmanager },
    });
    expect(JSON.stringify(res.body)).not.toContain('password');
    const [row] = await db.query('SELECT created_by FROM users WHERE id = ?', [newId]);
    expect(row.created_by).toBe(ids.hrexec);
  });

  it('rejects a duplicate email, bad references and roles above the creator', async () => {
    const agent = await loggedIn('hrexec');
    await agent.post('/api/employees').send(body()).expect(409);
    await agent.post('/api/employees').send({ ...body(), email: email('x1'), departmentId: 999999 }).expect(400);
    await agent.post('/api/employees').send({ ...body(), email: email('x2'), reportingManagerId: 999999 }).expect(400);
    await agent.post('/api/employees').send({ ...body(), email: email('x3'), shiftId: 999999 }).expect(400);
    await agent.post('/api/employees').send({ ...body(), email: email('x4'), roleId: roleIds.Hr_manager }).expect(403);
    await agent.post('/api/employees').send({ ...body(), email: email('x5'), roleId: roleIds.admin }).expect(403);
  });

  it('lists, filters and reads employees', async () => {
    const agent = await loggedIn('hrexec');
    const all = await agent.get('/api/employees').expect(200);
    const emails = all.body.employees.map((e: { email: string }) => e.email);
    expect(emails).toContain(email('newemp'));
    expect(emails).not.toContain(email('super'));
    expect(emails).not.toContain(email('admin'));
    const byManager = await agent.get(`/api/employees?reportingManagerId=${ids.hrmanager}`).expect(200);
    expect(byManager.body.employees.map((e: { id: number }) => e.id)).toContain(newId);
    await agent.get(`/api/employees/${newId}`).expect(200);
    await agent.get(`/api/employees/${ids.admin}`).expect(404);
  });

  it('updates an employee and protects the Reporting Person link', async () => {
    const agent = await loggedIn('hrexec');
    const res = await agent.patch(`/api/employees/${newId}`).send({ phone: '0779999999', status: 'ON_LEAVE' }).expect(200);
    expect(res.body.employee).toMatchObject({ phone: '0779999999', status: 'ON_LEAVE' });
    const [row] = await db.query('SELECT phone FROM user_profiles WHERE user_id = ?', [newId]);
    expect(row.phone).toBe('0779999999');

    await agent.patch(`/api/employees/${newId}`).send({ reportingManagerId: newId }).expect(400);
    // hrmanager reports to newId -> newId must not report to hrmanager's report chain
    await db.query('UPDATE user_profiles SET reporting_manager_id = ? WHERE user_id = ?', [newId, ids.hrmanager]);
    await agent.patch(`/api/employees/${newId}`).send({ reportingManagerId: ids.hrmanager }).expect(400);
    await db.query('UPDATE user_profiles SET reporting_manager_id = NULL WHERE user_id = ?', [ids.hrmanager]);

    const cleared = await agent.patch(`/api/employees/${newId}`).send({ reportingManagerId: null }).expect(200);
    expect(cleared.body.employee.reportingManager).toBeNull();
    await agent.patch(`/api/employees/${newId}`).send({ email: email('other') }).expect(400);
    await agent.patch(`/api/employees/${newId}`).send({}).expect(400);
  });
});

// ---------------------------------------------------------------------------
describe('Attendance and overtime', () => {
  useFreshApp();
  let attendanceId: number;
  let overtimeId: number;

  it('admin adds attendance; HR roles view and update it', async () => {
    const admin = await loggedIn('admin');
    const res = await admin
      .post('/api/attendance')
      .send({ employeeId: ids.emp1, workDate: '2026-12-01', checkIn: '08:05', checkOut: '16:00', status: 'LATE' })
      .expect(201);
    attendanceId = res.body.attendance.id;
    expect(res.body.attendance).toMatchObject({ employee: { id: ids.emp1 }, status: 'LATE' });
    await admin.post('/api/attendance').send({ employeeId: ids.emp1, workDate: '2026-12-01' }).expect(409);
    await admin.post('/api/attendance').send({ employeeId: 999999, workDate: '2026-12-02' }).expect(400);

    const exec = await loggedIn('hrexec');
    const list = await exec.get(`/api/attendance?employeeId=${ids.emp1}&from=2026-12-01&to=2026-12-31&status=LATE`).expect(200);
    expect(list.body.attendance.map((a: { id: number }) => a.id)).toContain(attendanceId);
    await exec.get(`/api/attendance/employee/${ids.emp1}`).expect(200);
    const updated = await exec.patch(`/api/attendance/${attendanceId}`).send({ checkOut: '17:30', status: 'PRESENT' }).expect(200);
    expect(updated.body.attendance).toMatchObject({ checkOut: '17:30:00', status: 'PRESENT' });
    await exec.patch(`/api/attendance/${attendanceId}`).send({ checkOut: '07:00' }).expect(400);
    await exec.post('/api/attendance').send({ employeeId: ids.emp1, workDate: '2026-12-03' }).expect(403);
  });

  it('HR roles add, view and update overtime', async () => {
    const exec = await loggedIn('hrexec');
    const res = await exec
      .post('/api/overtime')
      .send({ employeeId: ids.emp1, workDate: '2026-12-01', hours: 2.5, reason: 'Month end' })
      .expect(201);
    overtimeId = res.body.overtime.id;
    expect(res.body.overtime.hours).toBe(2.5);
    await exec.post('/api/overtime').send({ employeeId: ids.emp1, workDate: '2026-12-01', hours: 1 }).expect(409);
    await exec.post('/api/overtime').send({ employeeId: ids.emp1, workDate: '2026-12-02', hours: 30 }).expect(400);

    const list = await exec.get(`/api/overtime/employee/${ids.emp1}?from=2026-12-01&to=2026-12-31`).expect(200);
    expect(list.body.overtime.map((o: { id: number }) => o.id)).toContain(overtimeId);
    const updated = await exec.patch(`/api/overtime/${overtimeId}`).send({ hours: 3 }).expect(200);
    expect(updated.body.overtime.hours).toBe(3);
    const [row] = await db.query('SELECT hours FROM overtime_records WHERE id = ?', [overtimeId]);
    expect(Number(row.hours)).toBe(3);
  });
});

// ---------------------------------------------------------------------------
describe('Leave workflow', () => {
  useFreshApp();
  let leaveId: number;
  let ownLeaveId: number;

  it('submits a leave request as PENDING', async () => {
    const exec = await loggedIn('hrexec');
    const res = await exec
      .post('/api/leave-requests')
      .send({ employeeId: ids.emp1, leaveType: 'ANNUAL', startDate: '2026-12-20', endDate: '2026-12-22', reason: 'Trip' })
      .expect(201);
    leaveId = res.body.leaveRequest.id;
    expect(res.body.leaveRequest).toMatchObject({ status: 'PENDING', requestedBy: ids.hrexec });
    await exec
      .post('/api/leave-requests')
      .send({ employeeId: ids.emp1, leaveType: 'SICK', startDate: '2026-12-21', endDate: '2026-12-23' })
      .expect(409);
    await exec
      .post('/api/leave-requests')
      .send({ employeeId: ids.emp1, leaveType: 'SICK', startDate: '2026-12-30', endDate: '2026-12-28' })
      .expect(400);
  });

  it('an executive cannot approve their own request', async () => {
    const exec = await loggedIn('hrexec');
    const own = await exec
      .post('/api/leave-requests')
      .send({ employeeId: ids.hrexec, leaveType: 'CASUAL', startDate: '2027-01-05', endDate: '2027-01-05' })
      .expect(201);
    ownLeaveId = own.body.leaveRequest.id;
    await exec.post(`/api/leave-requests/${ownLeaveId}/approve`).send({}).expect(403);
    await exec.post(`/api/leave-requests/${ownLeaveId}/reject`).send({}).expect(403);
    const [row] = await db.query('SELECT status, decided_by FROM leave_requests WHERE id = ?', [ownLeaveId]);
    expect(row).toMatchObject({ status: 'PENDING', decided_by: null });
  });

  it('another HR user approves it; the approver and date are stored', async () => {
    const manager = await loggedIn('hrmanager');
    const res = await manager.post(`/api/leave-requests/${leaveId}/approve`).send({ note: 'Enjoy' }).expect(200);
    expect(res.body.leaveRequest).toMatchObject({
      status: 'APPROVED',
      decidedBy: { id: ids.hrmanager },
      decisionNote: 'Enjoy',
    });
    expect(res.body.leaveRequest.decidedAt).not.toBeNull();
    const [row] = await db.query('SELECT status, decided_by, decided_at FROM leave_requests WHERE id = ?', [leaveId]);
    expect(row.status).toBe('APPROVED');
    expect(row.decided_by).toBe(ids.hrmanager);
    expect(row.decided_at).not.toBeNull();
    // final: no second decision, no edit, no cancel
    await manager.post(`/api/leave-requests/${leaveId}/reject`).send({}).expect(409);
    await manager.patch(`/api/leave-requests/${leaveId}`).send({ reason: 'x' }).expect(409);
    await manager.post(`/api/leave-requests/${leaveId}/cancel`).send({}).expect(409);
  });

  it('rejects, edits, filters and cancels', async () => {
    const manager = await loggedIn('hrmanager');
    await manager.post(`/api/leave-requests/${ownLeaveId}/reject`).send({ note: 'Busy period' }).expect(200);
    const rejected = await manager.get(`/api/leave-requests?status=REJECTED&employeeId=${ids.hrexec}`).expect(200);
    expect(rejected.body.leaveRequests.map((l: { id: number }) => l.id)).toContain(ownLeaveId);

    const created = await manager
      .post('/api/leave-requests')
      .send({ employeeId: ids.emp2, leaveType: 'OTHER', startDate: '2027-02-01', endDate: '2027-02-02' })
      .expect(201);
    const id = created.body.leaveRequest.id;
    await manager.patch(`/api/leave-requests/${id}`).send({ endDate: '2027-02-03' }).expect(200);
    const cancelled = await manager.post(`/api/leave-requests/${id}/cancel`).send({}).expect(200);
    expect(cancelled.body.leaveRequest.status).toBe('CANCELLED');
    await manager.get(`/api/leave-requests/employee/${ids.emp2}`).expect(200);
  });
});

// ---------------------------------------------------------------------------
describe('Goals and performance reviews (Hr_manager and Admin)', () => {
  useFreshApp();
  let goalId: number;

  it('Hr_executive cannot create goals or reviews', async () => {
    const exec = await loggedIn('hrexec');
    await exec.post('/api/goals').send({ employeeId: ids.emp1, title: 'x' }).expect(403);
    await exec.post('/api/performance-reviews').send({}).expect(403);
    await exec.get('/api/goals').expect(403);
    await exec.get('/api/performance-reviews').expect(403);
  });

  it('Hr_manager creates, views and updates goals and manages their status', async () => {
    const manager = await loggedIn('hrmanager');
    const res = await manager
      .post('/api/goals')
      .send({ employeeId: ids.emp1, title: 'Ship the HR module', targetDate: '2027-03-31' })
      .expect(201);
    goalId = res.body.goal.id;
    expect(res.body.goal).toMatchObject({ status: 'NOT_STARTED', employee: { id: ids.emp1 } });
    await manager.get(`/api/goals?employeeId=${ids.emp1}`).expect(200);
    await manager.patch(`/api/goals/${goalId}`).send({ description: 'Q1' }).expect(200);
    await manager.patch(`/api/goals/${goalId}/status`).send({ status: 'IN_PROGRESS' }).expect(200);
    await manager.patch(`/api/goals/${goalId}/status`).send({ status: 'COMPLETED' }).expect(200);
    await manager.patch(`/api/goals/${goalId}/status`).send({ status: 'IN_PROGRESS' }).expect(409);
    await manager.patch(`/api/goals/${goalId}/status`).send({ status: 'DONE' }).expect(400);
    const [row] = await db.query('SELECT status FROM goals WHERE id = ?', [goalId]);
    expect(row.status).toBe('COMPLETED');
  });

  it('Hr_manager creates, views and updates performance reviews', async () => {
    const manager = await loggedIn('hrmanager');
    const body = { employeeId: ids.emp1, periodStart: '2026-01-01', periodEnd: '2026-06-30', rating: 4, comments: 'Solid' };
    const res = await manager.post('/api/performance-reviews').send(body).expect(201);
    const id = res.body.review.id;
    expect(res.body.review).toMatchObject({ rating: 4, reviewer: { id: ids.hrmanager } });
    await manager.post('/api/performance-reviews').send(body).expect(409);
    await manager.post('/api/performance-reviews').send({ ...body, periodStart: '2026-07-01', periodEnd: '2026-12-31', rating: 6 }).expect(400);
    await manager.post('/api/performance-reviews').send({ ...body, employeeId: ids.hrmanager, periodStart: '2025-01-01', periodEnd: '2025-06-30' }).expect(400);
    const updated = await manager.patch(`/api/performance-reviews/${id}`).send({ rating: 5 }).expect(200);
    expect(updated.body.review.rating).toBe(5);
    await manager.get(`/api/performance-reviews/employee/${ids.emp1}`).expect(200);
    await manager.get(`/api/performance-reviews/${id}`).expect(200);
  });
});

// ---------------------------------------------------------------------------
describe('Training', () => {
  useFreshApp();

  it('HR Executive adds, updates, views training and enrols employees', async () => {
    const exec = await loggedIn('hrexec');
    const body = { title: `${PREFIX}Safety`, provider: 'Acme', startDate: '2027-01-10', endDate: '2027-01-12' };
    const created = await exec.post('/api/trainings').send(body).expect(201);
    const id = created.body.training.id;
    await exec.post('/api/trainings').send(body).expect(409);
    await exec.post('/api/trainings').send({ ...body, title: `${PREFIX}Bad`, endDate: '2027-01-01' }).expect(400);

    await exec.patch(`/api/trainings/${id}`).send({ provider: 'Globex' }).expect(200);
    const enrolled = await exec.post(`/api/trainings/${id}/enrollments`).send({ employeeId: ids.emp1 }).expect(201);
    const enrollmentId = enrolled.body.training.participants[0].id;
    await exec.post(`/api/trainings/${id}/enrollments`).send({ employeeId: ids.emp1 }).expect(409);
    await exec.post(`/api/trainings/${id}/enrollments`).send({ employeeId: 999999 }).expect(400);

    const done = await exec.patch(`/api/trainings/${id}/enrollments/${enrollmentId}`).send({ status: 'COMPLETED' }).expect(200);
    expect(done.body.training.participants[0]).toMatchObject({ status: 'COMPLETED' });
    expect(done.body.training.participants[0].completedOn).not.toBeNull();

    const mine = await exec.get(`/api/trainings/employee/${ids.emp1}`).expect(200);
    expect(mine.body.trainings.map((t: { training: { id: number } }) => t.training.id)).toContain(id);
    const list = await exec.get('/api/trainings').expect(200);
    expect(list.body.trainings.find((t: { id: number }) => t.id === id).participantCount).toBe(1);
    await exec.get(`/api/trainings/${id}`).expect(200);
  });
});

// ---------------------------------------------------------------------------
describe('Departments and work shifts', () => {
  useFreshApp();

  it('admin manages departments; HR roles can only read them', async () => {
    const admin = await loggedIn('admin');
    const created = await admin.post('/api/departments').send({ name: `${PREFIX}Ops`, description: 'Operations' }).expect(201);
    const id = created.body.department.id;
    await admin.post('/api/departments').send({ name: `${PREFIX}Ops` }).expect(409);
    await admin.patch(`/api/departments/${id}`).send({ description: 'Ops team' }).expect(200);
    await admin.patch(`/api/departments/${id}`).send({ name: `${PREFIX}Dept` }).expect(409);
    await admin.get(`/api/departments/${id}`).expect(200);
    await admin.delete(`/api/departments/${departmentId}`).expect(409); // has employees
    await admin.delete(`/api/departments/${id}`).expect(200);
    await admin.get(`/api/departments/${id}`).expect(404);

    const exec = await loggedIn('hrexec');
    const list = await exec.get('/api/departments').expect(200);
    expect(list.body.departments.map((d: { id: number }) => d.id)).toContain(departmentId);
    await exec.post('/api/departments').send({ name: `${PREFIX}Nope` }).expect(403);
  });

  it('admin manages work shifts; HR roles can only read them', async () => {
    const admin = await loggedIn('admin');
    const created = await admin.post('/api/work-shifts').send({ name: `${PREFIX}Night`, startTime: '22:00', endTime: '06:00' }).expect(201);
    expect(created.body.shift).toMatchObject({ startTime: '22:00:00', endTime: '06:00:00', isActive: true });
    await admin.post('/api/work-shifts').send({ name: `${PREFIX}Night`, startTime: '22:00', endTime: '06:00' }).expect(409);
    await admin.post('/api/work-shifts').send({ name: `${PREFIX}Same`, startTime: '08:00', endTime: '08:00' }).expect(400);
    await admin.post('/api/work-shifts').send({ name: `${PREFIX}Bad`, startTime: '25:00', endTime: '06:00' }).expect(400);
    const updated = await admin.patch(`/api/work-shifts/${created.body.shift.id}`).send({ isActive: false }).expect(200);
    expect(updated.body.shift.isActive).toBe(false);

    const manager = await loggedIn('hrmanager');
    await manager.get('/api/work-shifts').expect(200);
    await manager.post('/api/work-shifts').send({ name: `${PREFIX}Nope`, startTime: '01:00', endTime: '02:00' }).expect(403);
  });
});
