import { ConflictException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { User } from '../users/entities/user.entity.js';
import { GoalComment } from './entities/goal-comment.entity.js';
import { GoalTask } from './entities/goal-task.entity.js';
import { Goal, GoalStatus } from './entities/goal.entity.js';
import { GoalsService } from './goals.service.js';

function createService(status: GoalStatus) {
  const goal = { id: 1, userId: 2, title: 'g', status, user: { id: 2, profile: null } } as unknown as Goal;
  const save = vi.fn((value: Goal) => Promise.resolve(value));
  const repo = {
    findOne: () => Promise.resolve(goal),
    findBy: () => Promise.resolve([]),
    find: () => Promise.resolve([]),
    save,
  } as unknown as Repository<Goal>;
  const service = new GoalsService(
    repo,
    repo as unknown as Repository<GoalTask>,
    repo as unknown as Repository<GoalComment>,
    {} as Repository<User>,
  );
  return { service, save };
}

describe('GoalsService.updateStatus', () => {
  it('moves a goal forward', async () => {
    const { service, save } = createService(GoalStatus.NOT_STARTED);
    await service.updateStatus(1, { status: GoalStatus.IN_PROGRESS });
    expect(save).toHaveBeenCalledOnce();
  });

  it('does not reopen a COMPLETED or CANCELLED goal', async () => {
    for (const status of [GoalStatus.COMPLETED, GoalStatus.CANCELLED]) {
      const { service, save } = createService(status);
      await expect(
        service.updateStatus(1, { status: GoalStatus.IN_PROGRESS }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(save).not.toHaveBeenCalled();
    }
  });
});
