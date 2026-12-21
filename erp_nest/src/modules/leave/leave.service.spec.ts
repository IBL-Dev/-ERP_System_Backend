import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import type { User } from '../users/entities/user.entity.js';
import { LeaveRequest, LeaveStatus, LeaveType } from './entities/leave-request.entity.js';
import { LeaveService } from './leave.service.js';

const actor = (id: number): AuthenticatedUser => ({
  id,
  email: `u${id}@example.com`,
  role: RoleName.HR_EXECUTIVE,
});

function createService(options: { status?: LeaveStatus; overlap?: boolean; affected?: number }) {
  const leave = {
    id: 5,
    userId: 7,
    leaveType: LeaveType.ANNUAL,
    startDate: '2026-12-20',
    endDate: '2026-12-22',
    reason: null,
    status: options.status ?? LeaveStatus.PENDING,
    user: { id: 7, email: 'e@example.com', profile: null },
    decider: null,
  } as unknown as LeaveRequest;

  const update = vi.fn(() => Promise.resolve({ affected: options.affected ?? 1 }));
  const overlapQuery = {
    where: () => overlapQuery,
    andWhere: () => overlapQuery,
    getExists: () => Promise.resolve(options.overlap ?? false),
  };
  const repo = {
    findOne: () => Promise.resolve(leave),
    update,
    createQueryBuilder: () => overlapQuery,
  } as unknown as Repository<LeaveRequest>;

  return { service: new LeaveService(repo, {} as Repository<User>), update };
}

describe('LeaveService approval rules', () => {
  it('records approver and approval date when approving', async () => {
    const { service, update } = createService({});
    await service.approve(5, { note: 'ok' }, actor(1));
    expect(update).toHaveBeenCalledWith(
      { id: 5, status: LeaveStatus.PENDING },
      expect.objectContaining({
        status: LeaveStatus.APPROVED,
        decidedBy: 1,
        decidedAt: expect.any(Date),
        decisionNote: 'ok',
      }),
    );
  });

  it('does not let anyone approve or reject their own request', async () => {
    const { service, update } = createService({});
    await expect(service.approve(5, {}, actor(7))).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.reject(5, {}, actor(7))).rejects.toBeInstanceOf(ForbiddenException);
    expect(update).not.toHaveBeenCalled();
  });

  it('only decides PENDING requests', async () => {
    for (const status of [LeaveStatus.APPROVED, LeaveStatus.REJECTED, LeaveStatus.CANCELLED]) {
      const { service } = createService({ status });
      await expect(service.approve(5, {}, actor(1))).rejects.toBeInstanceOf(ConflictException);
      await expect(service.reject(5, {}, actor(1))).rejects.toBeInstanceOf(ConflictException);
    }
  });

  it('refuses to approve leave that overlaps approved leave', async () => {
    const { service, update } = createService({ overlap: true });
    await expect(service.approve(5, {}, actor(1))).rejects.toBeInstanceOf(ConflictException);
    expect(update).not.toHaveBeenCalled();
  });

  it('loses cleanly when two people decide at the same moment', async () => {
    const { service } = createService({ affected: 0 });
    await expect(service.reject(5, {}, actor(1))).rejects.toBeInstanceOf(ConflictException);
  });

  it('can cancel only a pending request', async () => {
    const { service } = createService({ status: LeaveStatus.APPROVED });
    await expect(service.cancel(5)).rejects.toBeInstanceOf(ConflictException);
  });
});
