import { Test } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/app.setup.js';

/**
 * End-to-end tests for the Phase 6 HR additions: roles list, job positions,
 * department code/manager, employee position/contract/salary, shift grace
 * minutes, attendance shift/overtime, overtime approval, goal tasks and
 * comments, review stages and comments, training records, payroll runs.
 * Runs against the REAL MySQL database from .env. Everything it creates uses
 * an "@hr6.test" email or an "E2E_P6_" name and is removed at the end.
 */
const PASSWORD = 'Passw0rd!test';
const DOMAIN = '@hr6.test';
const PREFIX = 'E2E_P6_';
const email = (name: string) => `${name}${DOMAIN}`;

let nest: Awaited<ReturnType<typeof createApp>>['nest'];
let store: { close: () => void };
let http: ReturnType<typeof nest.getHttpServer>;
let db: DataSource;
const roleIds: Record<string, number> = {};
const ids: Record<string, number> = {};
let departmentId: number;

async function createApp() {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  const { store } = setupApp(app);
  await app.init();
  return { nest: app, store };
}

async function seedUser(name: string, role: string) {
  const hash = await bcrypt.hash(PASSWORD, 4);
  const result = await db.query(
    'INSERT INTO users (email, password_hash, role_id, is_active) VALUES (?, ?, ?, 1)',
    [email(name), hash, roleIds[role]],
  );
  await db.query(
    `INSERT INTO user_profiles (user_id, first_name, last_name, department_id)
     VALUES (?, ?, 'Tester', ?)`,
    [result.insertId, name, departmentId],
  );
  ids[name] = result.insertId as number;
}

async function cleanup() {
  const users: { id: number }[] = await db.query('SELECT id FROM users WHERE email LIKE ?', [`%${DOMAIN}`]);
  for (const { id } of users) {
    await db.query('DELETE FROM sessions WHERE data LIKE ?', [`%"userId":${id}}%`]);
  }
  await db.query('DELETE FROM users WHERE email LIKE ? AND created_by IS NOT NULL', [`%${DOMAIN}`]);
  await db.query('DELETE FROM users WHERE email LIKE ?', [`%${DOMAIN}`]);
  await db.query('DELETE FROM trainings WHERE title LIKE ?', [`${PREFIX}%`]);
  await db.query('DELETE FROM work_shifts WHERE name LIKE ?', [`${PREFIX}%`]);
  await db.query('DELETE FROM payroll_runs WHERE period_start >= ?', ['2099-01-01']);
  await db.query('UPDATE departments SET manager_id = NULL WHERE name LIKE ?', [`${PREFIX}%`]);
  await db.query('DELETE FROM job_positions WHERE name LIKE ?', [`${PREFIX}%`]);
  await db.query('DELETE FROM departments WHERE name LIKE ?', [`${PREFIX}%`]);
}

const agents = new Map<string, ReturnType<typeof request.agent>>();
const as = async (who: string) => {
  const cached = agents.get(who);
  if (cached) return cached;
  const agent = request.agent(http);
  await agent.post('/api/auth/login').send({ email: email(who), password: PASSWORD }).expect(200);
  agents.set(who, agent);
  return agent;
};

beforeAll(async () => {
  ({ nest, store } = await createApp());
  http = nest.getHttpServer();
  db = nest.get(DataSource);
  await cleanup();
  const roles: { id: number; name: string }[] = await db.query('SELECT id, name FROM roles');
  for (const role of roles) roleIds[role.name] = role.id;
  const dept = await db.query('INSERT INTO departments (name) VALUES (?)', [`${PREFIX}Dept`]);
  departmentId = dept.insertId;
  await seedUser('super', 'super_admin');
  await seedUser('admin', 'admin');
  await seedUser('hrmanager', 'Hr_manager');
  await seedUser('hrexec', 'Hr_executive');
  await seedUser('emp1', 'Hr_executive');
  await seedUser('emp2', 'Hr_executive');
});

afterAll(async () => {
  await cleanup();
  store.close();
  await nest.close();
});

describe('GET /api/roles', () => {
  it('lists assignable roles, hiding admin roles; Hr_manager only for Admin/Super Admin', async () => {
    const admin = await as('admin');
    const forAdmin = (await admin.get('/api/roles').expect(200)).body.roles.map((r: { name: string }) => r.name);
    expect(forAdmin).toContain('Hr_manager');
    expect(forAdmin).not.toContain('admin');
    expect(forAdmin).not.toContain('super_admin');

    const exec = await as('hrexec');
    const forExec = (await exec.get('/api/roles').expect(200)).body.roles.map((r: { name: string }) => r.name);
    expect(forExec).toContain('Hr_executive');
    expect(forExec).not.toContain('Hr_manager');
  });
});

describe('job positions', () => {
  let positionId: number;
  it('lets Admin create, HR staff read, and blocks HR from writing', async () => {
    const admin = await as('admin');
    const created = await admin
      .post('/api/job-positions')
      .send({ name: `${PREFIX}Stock Controller`, departmentId, payGrade: 'executive' })
      .expect(201);
    positionId = created.body.jobPosition.id;
    expect(created.body.jobPosition).toMatchObject({ departmentId, payGrade: 'executive' });

    await admin.post('/api/job-positions').send({ name: `${PREFIX}Stock Controller`, departmentId }).expect(409);
    await admin.post('/api/job-positions').send({ name: 'x', departmentId: 999999 }).expect(400);

    const manager = await as('hrmanager');
    const list = await manager.get('/api/job-positions').expect(200);
    expect(list.body.jobPositions.some((p: { id: number }) => p.id === positionId)).toBe(true);
    await manager.post('/api/job-positions').send({ name: `${PREFIX}Other`, departmentId }).expect(403);
    await request(http).get('/api/job-positions').expect(401);
  });

  it('refuses to delete a position an employee holds', async () => {
    const admin = await as('admin');
    await db.query('UPDATE user_profiles SET position_id = ? WHERE user_id = ?', [positionId, ids.emp2]);
    await admin.delete(`/api/job-positions/${positionId}`).expect(409);
    await db.query('UPDATE user_profiles SET position_id = NULL WHERE user_id = ?', [ids.emp2]);
    await admin.delete(`/api/job-positions/${positionId}`).expect(200);
  });
});

describe('departments: code and head', () => {
  it('stores a code and a manager, and rejects duplicates and non-employees', async () => {
    const admin = await as('admin');
    const res = await admin
      .post('/api/departments')
      .send({ name: `${PREFIX}Ops`, code: 'p6ops', managerId: ids.emp1 })
      .expect(201);
    expect(res.body.department).toMatchObject({ code: 'P6OPS', managerId: ids.emp1 });
    await admin.post('/api/departments').send({ name: `${PREFIX}Ops2`, code: 'P6OPS' }).expect(409);
    await admin.post('/api/departments').send({ name: `${PREFIX}Ops3`, managerId: 999999 }).expect(400);
    const updated = await admin
      .patch(`/api/departments/${res.body.department.id}`)
      .send({ managerId: ids.emp2 })
      .expect(200);
    expect(updated.body.department.managerId).toBe(ids.emp2);
  });
});

describe('employees: position, contract, salary', () => {
  let positionId: number;
  let employeeId: number;

  it('creates an employee with a position, contract and starting salary', async () => {
    const pos = await (await as('admin'))
      .post('/api/job-positions')
      .send({ name: `${PREFIX}Clerk`, departmentId })
      .expect(201);
    positionId = pos.body.jobPosition.id;

    const manager = await as('hrmanager');
    const res = await manager
      .post('/api/employees')
      .send({
        email: email('newhire'),
        password: PASSWORD,
        roleId: roleIds['Hr_executive'],
        firstName: 'New',
        lastName: 'Hire',
        departmentId,
        hireDate: '2026-12-01',
        positionId,
        address: '1 Test Road',
        dateOfBirth: '1995-05-05',
        contractType: 'fixed-term',
        contractStart: '2026-12-01',
        contractEnd: '2027-11-30',
        salary: 120000,
      })
      .expect(201);
    employeeId = res.body.employee.id;
    expect(res.body.employee).toMatchObject({
      position: { id: positionId },
      address: '1 Test Road',
      contract: { type: 'fixed-term', start: '2026-12-01', end: '2027-11-30' },
    });
    expect(res.body.employee.salaryHistory).toEqual([
      expect.objectContaining({ amount: 120000, reason: 'Starting salary', effectiveDate: '2026-12-01' }),
    ]);
  });

  it('hides salaries from Admin and refuses Admin a starting salary', async () => {
    const admin = await as('admin');
    const read = await admin.get(`/api/employees/${employeeId}`).expect(200);
    expect(read.body.employee.salaryHistory).toBeNull();
    const list = await admin.get('/api/employees').expect(200);
    expect(list.body.employees.every((e: { salaryHistory: unknown }) => e.salaryHistory === null)).toBe(true);
    await admin
      .post('/api/employees')
      .send({
        email: email('nosalary'),
        password: PASSWORD,
        roleId: roleIds['Hr_executive'],
        firstName: 'No',
        lastName: 'Salary',
        departmentId,
        salary: 1,
      })
      .expect(403);
  });

  it('records salary changes, newest first, for Hr_manager and Hr_executive but not Admin', async () => {
    const manager = await as('hrmanager');
    const res = await manager
      .post(`/api/employees/${employeeId}/salary-changes`)
      .send({ effectiveDate: '2027-03-01', amount: 135000, reason: 'Annual review' })
      .expect(201);
    expect(res.body.employee.salaryHistory[0]).toMatchObject({ amount: 135000, reason: 'Annual review' });
    expect(res.body.employee.salaryHistory).toHaveLength(2);
    await (await as('admin'))
      .post(`/api/employees/${employeeId}/salary-changes`)
      .send({ effectiveDate: '2027-04-01', amount: 1, reason: 'x' })
      .expect(403);
    await manager.post(`/api/employees/${employeeId}/salary-changes`).send({ amount: 1 }).expect(400);
  });

  it('updates the contract and clears the position; rejects an end before the start', async () => {
    const manager = await as('hrmanager');
    await manager.patch(`/api/employees/${employeeId}`).send({ contractEnd: '2026-01-01' }).expect(400);
    const res = await manager
      .patch(`/api/employees/${employeeId}`)
      .send({ positionId: null, contractType: 'permanent', contractEnd: null })
      .expect(200);
    expect(res.body.employee.position).toBeNull();
    expect(res.body.employee.contract).toMatchObject({ type: 'permanent', end: null });
  });
});

describe('shifts, attendance, overtime', () => {
  let shiftId: number;
  it('stores grace minutes on a shift', async () => {
    const admin = await as('admin');
    const res = await admin
      .post('/api/work-shifts')
      .send({ name: `${PREFIX}Day`, startTime: '08:00', endTime: '16:00', graceMinutes: 10 })
      .expect(201);
    shiftId = res.body.workShift?.id ?? res.body.shift?.id;
    expect(shiftId).toBeDefined();
    const read = await admin.get(`/api/work-shifts/${shiftId}`).expect(200);
    expect(JSON.stringify(read.body)).toContain('"graceMinutes":10');
  });

  it('records attendance with a shift and manual overtime minutes', async () => {
    const admin = await as('admin');
    const res = await admin
      .post('/api/attendance')
      .send({ employeeId: ids.emp1, workDate: '2026-12-10', status: 'PRESENT', checkIn: '08:05', checkOut: '17:00', shiftId, overtimeMinutes: 45 })
      .expect(201);
    expect(res.body.attendance).toMatchObject({ shiftId, overtimeMinutes: 45 });
    await admin
      .post('/api/attendance')
      .send({ employeeId: ids.emp1, workDate: '2026-12-11', status: 'PRESENT', shiftId: 999999 })
      .expect(400);
  });

  it('clears times, note and manual overtime with null when a day is corrected to absent', async () => {
    const admin = await as('admin');
    const created = await admin
      .post('/api/attendance')
      .send({ employeeId: ids.emp2, workDate: '2026-12-12', status: 'PRESENT', checkIn: '08:00', checkOut: '16:30', notes: 'x', shiftId, overtimeMinutes: 30 })
      .expect(201);
    const fixed = await admin
      .patch(`/api/attendance/${created.body.attendance.id}`)
      .send({ status: 'ABSENT', checkIn: null, checkOut: null, notes: '', overtimeMinutes: null })
      .expect(200);
    expect(fixed.body.attendance).toMatchObject({ status: 'ABSENT', checkIn: null, checkOut: null, notes: null, overtimeMinutes: null });
  });

  it('approves overtime, blocks self-approval and keeps pending as the default', async () => {
    const manager = await as('hrmanager');
    const created = await manager
      .post('/api/overtime')
      .send({ employeeId: ids.emp1, workDate: '2026-12-10', hours: 2, rate: 500, reason: 'Stock count' })
      .expect(201);
    const overtime = created.body.overtime;
    expect(overtime).toMatchObject({ status: 'PENDING', rate: 500, totalAmount: 1000, approvedBy: null });

    // emp1 (Hr_executive) cannot approve their own overtime.
    await (await as('emp1')).post(`/api/overtime/${overtime.id}/approve`).expect(403);

    const approved = await manager.post(`/api/overtime/${overtime.id}/approve`).expect(201);
    expect(approved.body.overtime.status).toBe('APPROVED');
    expect(approved.body.overtime.approvedBy.id).toBe(ids.hrmanager);

    const rejected = await manager.post(`/api/overtime/${overtime.id}/reject`).expect(201);
    expect(rejected.body.overtime.status).toBe('REJECTED');

    const filtered = await manager.get('/api/overtime?status=REJECTED').expect(200);
    expect(filtered.body.overtime.some((o: { id: number }) => o.id === overtime.id)).toBe(true);
  });
});

describe('goals: progress, tasks, comments', () => {
  let goalId: number;
  it('creates a goal with a checklist and derives progress and status from it', async () => {
    const manager = await as('hrmanager');
    const res = await manager
      .post('/api/goals')
      .send({ employeeId: ids.emp1, title: `${PREFIX}Goal`, targetDate: '2027-06-30', tasks: ['One', 'Two'] })
      .expect(201);
    goalId = res.body.goal.id;
    expect(res.body.goal).toMatchObject({ progress: 0, status: 'NOT_STARTED' });
    expect(res.body.goal.tasks).toHaveLength(2);

    const first = res.body.goal.tasks[0].id;
    const half = await manager.patch(`/api/goals/${goalId}/tasks/${first}`).send({ done: true }).expect(200);
    expect(half.body.goal).toMatchObject({ progress: 50, status: 'IN_PROGRESS' });

    const second = res.body.goal.tasks[1].id;
    const done = await manager.patch(`/api/goals/${goalId}/tasks/${second}`).send({ done: true }).expect(200);
    expect(done.body.goal).toMatchObject({ progress: 100, status: 'COMPLETED' });

    // Un-ticking reopens it; progress cannot be set by hand while tasks exist.
    const reopened = await manager.patch(`/api/goals/${goalId}/tasks/${second}`).send({ done: false }).expect(200);
    expect(reopened.body.goal.status).toBe('IN_PROGRESS');
    await manager.patch(`/api/goals/${goalId}/progress`).send({ progress: 80 }).expect(409);

    const added = await manager.post(`/api/goals/${goalId}/tasks`).send({ text: 'Three' }).expect(201);
    expect(added.body.goal.tasks).toHaveLength(3);
    const removed = await manager.delete(`/api/goals/${goalId}/tasks/${added.body.goal.tasks[2].id}`).expect(200);
    expect(removed.body.goal.tasks).toHaveLength(2);
  });

  it('sets progress by hand for a goal without tasks, and adds comments', async () => {
    const manager = await as('hrmanager');
    const g = await manager.post('/api/goals').send({ employeeId: ids.emp2, title: `${PREFIX}Plain` }).expect(201);
    const res = await manager.patch(`/api/goals/${g.body.goal.id}/progress`).send({ progress: 30 }).expect(200);
    expect(res.body.goal).toMatchObject({ progress: 30, status: 'IN_PROGRESS' });
    await manager.patch(`/api/goals/${g.body.goal.id}/progress`).send({ progress: 101 }).expect(400);

    const c = await manager.post(`/api/goals/${g.body.goal.id}/comments`).send({ text: 'Good start' }).expect(201);
    expect(c.body.goal.comments[0]).toMatchObject({ text: 'Good start', by: 'hrmanager Tester' });
    await (await as('hrexec')).post(`/api/goals/${g.body.goal.id}/comments`).send({ text: 'x' }).expect(403);
  });
});

describe('performance reviews: stages and comments', () => {
  it('moves a review self-review -> manager-review -> completed and keeps a thread', async () => {
    const manager = await as('hrmanager');
    const created = await manager
      .post('/api/performance-reviews')
      .send({ employeeId: ids.emp1, cycle: 'P6 2026', comment: 'Kick-off' })
      .expect(201);
    const review = created.body.review;
    expect(review).toMatchObject({ stage: 'self-review', score: null, approvedBy: null });
    expect(review.commentThread).toHaveLength(1);

    await manager.post('/api/performance-reviews').send({ employeeId: ids.emp1, cycle: 'P6 2026' }).expect(409);
    await manager.post('/api/performance-reviews').send({ employeeId: ids.hrmanager, cycle: 'P6 2026' }).expect(400);

    const step1 = await manager.post(`/api/performance-reviews/${review.id}/advance`).send({}).expect(201);
    expect(step1.body.review.stage).toBe('manager-review');
    await manager.post(`/api/performance-reviews/${review.id}/advance`).send({}).expect(400);

    const step2 = await manager.post(`/api/performance-reviews/${review.id}/advance`).send({ score: 88 }).expect(201);
    expect(step2.body.review).toMatchObject({ stage: 'completed', score: 88 });
    expect(step2.body.review.approvedBy.id).toBe(ids.hrmanager);
    await manager.post(`/api/performance-reviews/${review.id}/advance`).send({ score: 90 }).expect(409);

    const withComment = await manager
      .post(`/api/performance-reviews/${review.id}/comments`)
      .send({ text: 'Well done' })
      .expect(201);
    expect(withComment.body.review.commentThread[0].text).toBe('Well done');
  });

  it('still accepts the Phase 5 shape (period + 1-5 rating)', async () => {
    const manager = await as('hrmanager');
    const res = await manager
      .post('/api/performance-reviews')
      .send({ employeeId: ids.emp2, periodStart: '2026-01-01', periodEnd: '2026-06-30', rating: 4, comments: 'ok' })
      .expect(201);
    expect(res.body.review).toMatchObject({ stage: 'completed', score: 80, rating: 4 });
    await manager.post('/api/performance-reviews').send({ employeeId: ids.emp2 }).expect(400);
  });
});

describe('training records', () => {
  it('creates, updates and splits shared trainings per employee', async () => {
    const exec = await as('hrexec');
    const body = { name: `${PREFIX}Safety`, trainer: 'Outside Co', startDate: '2026-12-20', endDate: '2026-12-22' };
    const a = await exec.post('/api/training-records').send({ ...body, employeeId: ids.emp1 }).expect(201);
    const b = await exec.post('/api/training-records').send({ ...body, employeeId: ids.emp2, status: 'IN_PROGRESS' }).expect(201);
    expect(a.body.record).toMatchObject({ status: 'SCHEDULED', trainer: 'Outside Co', name: body.name });
    expect(a.body.record.trainingId).toBe(b.body.record.trainingId);
    await exec.post('/api/training-records').send({ ...body, employeeId: ids.emp1 }).expect(409);

    // Changing details for one person must not change the other person's record.
    await exec.patch(`/api/training-records/${a.body.record.id}`).send({ trainer: 'Internal', startDate: '2026-12-21' }).expect(200);
    const list = await exec.get(`/api/training-records?employeeId=${ids.emp2}`).expect(200);
    expect(list.body.records[0]).toMatchObject({ trainer: 'Outside Co', startDate: '2026-12-20' });

    const done = await exec.patch(`/api/training-records/${b.body.record.id}`).send({ status: 'COMPLETED' }).expect(200);
    expect(done.body.record.status).toBe('COMPLETED');
    expect(done.body.record.completedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await exec.patch(`/api/training-records/${b.body.record.id}`).send({ completedOn: '2026-12-22', status: 'SCHEDULED' }).expect(400);
    await exec.patch(`/api/training-records/${b.body.record.id}`).send({}).expect(400);
    await request(http).get('/api/training-records').expect(401);
  });
});

describe('payroll runs', () => {
  it('is readable by HR payroll roles, writable by Super Admin only, and moves forward only', async () => {
    const superAdmin = await as('super');
    const run = await superAdmin
      .post('/api/payroll-runs')
      .send({ periodStart: '2099-01-01', periodEnd: '2099-01-31' })
      .expect(201);
    const id = run.body.payrollRun.id;
    expect(run.body.payrollRun).toMatchObject({ status: 'DRAFT', totalPayout: null });
    await superAdmin.post('/api/payroll-runs').send({ periodStart: '2099-01-01', periodEnd: '2099-01-31' }).expect(409);
    await superAdmin.post('/api/payroll-runs').send({ periodStart: '2099-02-01', periodEnd: '2099-01-01' }).expect(400);

    await (await as('hrmanager')).post('/api/payroll-runs').send({ periodStart: '2099-03-01', periodEnd: '2099-03-31' }).expect(403);
    await (await as('hrmanager')).patch(`/api/payroll-runs/${id}/status`).send({ status: 'FINALIZED', totalPayout: 1 }).expect(403);
    const list = await (await as('hrexec')).get('/api/payroll-runs').expect(200);
    expect(list.body.payrollRuns.some((r: { id: number }) => r.id === id)).toBe(true);
    await (await as('admin')).get('/api/payroll-runs').expect(403);

    await superAdmin.patch(`/api/payroll-runs/${id}/status`).send({ status: 'PAID' }).expect(409);
    await superAdmin.patch(`/api/payroll-runs/${id}/status`).send({ status: 'FINALIZED' }).expect(400);
    const fin = await superAdmin.patch(`/api/payroll-runs/${id}/status`).send({ status: 'FINALIZED', totalPayout: 456789.5 }).expect(200);
    expect(fin.body.payrollRun).toMatchObject({ status: 'FINALIZED', totalPayout: 456789.5 });
    await superAdmin.patch(`/api/payroll-runs/${id}/status`).send({ status: 'PAID' }).expect(200);
    await superAdmin.patch(`/api/payroll-runs/${id}/status`).send({ status: 'DRAFT' }).expect(409);
  });
});
