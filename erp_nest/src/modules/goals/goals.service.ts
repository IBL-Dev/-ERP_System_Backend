import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { assertEmployeeExists, personRef } from '../../common/utils/person.js';
import { User } from '../users/entities/user.entity.js';
import type {
  CreateGoalCommentDto,
  CreateGoalDto,
  CreateGoalTaskDto,
  GoalQueryDto,
  UpdateGoalDto,
  UpdateGoalProgressDto,
  UpdateGoalStatusDto,
  UpdateGoalTaskDto,
} from './dto/goal.dto.js';
import { GoalComment } from './entities/goal-comment.entity.js';
import { GoalTask } from './entities/goal-task.entity.js';
import { Goal, GoalStatus } from './entities/goal.entity.js';

const fullName = (user: User | null): string => {
  if (!user) return 'Unknown';
  const name = `${user.profile?.firstName ?? ''} ${user.profile?.lastName ?? ''}`.trim();
  return name || user.email;
};

/** Progress is the share of finished to-do points when there are any. */
const progressOf = (goal: Goal, tasks: GoalTask[]): number =>
  tasks.length === 0
    ? goal.progress
    : Math.round((tasks.filter((t) => t.done).length / tasks.length) * 100);

function toResponse(goal: Goal, tasks: GoalTask[], comments: GoalComment[]) {
  return {
    id: goal.id,
    employee: personRef(goal.user),
    title: goal.title,
    description: goal.description,
    targetDate: goal.targetDate,
    status: goal.status,
    progress: progressOf(goal, tasks),
    tasks: tasks.map((t) => ({ id: t.id, text: t.text, done: t.done })),
    comments: comments.map((c) => ({
      id: c.id,
      by: fullName(c.author),
      at: c.createdAt,
      text: c.text,
    })),
    createdBy: goal.createdBy,
    createdAt: goal.createdAt,
    updatedAt: goal.updatedAt,
  };
}

/** Statuses a goal may move to by hand. COMPLETED and CANCELLED are final. */
const TRANSITIONS: Record<GoalStatus, GoalStatus[]> = {
  [GoalStatus.NOT_STARTED]: [GoalStatus.IN_PROGRESS, GoalStatus.COMPLETED, GoalStatus.CANCELLED],
  [GoalStatus.IN_PROGRESS]: [GoalStatus.NOT_STARTED, GoalStatus.COMPLETED, GoalStatus.CANCELLED],
  [GoalStatus.COMPLETED]: [],
  [GoalStatus.CANCELLED]: [],
};

@Injectable()
export class GoalsService {
  constructor(
    @InjectRepository(Goal) private readonly goals: Repository<Goal>,
    @InjectRepository(GoalTask) private readonly tasks: Repository<GoalTask>,
    @InjectRepository(GoalComment)
    private readonly comments: Repository<GoalComment>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async findAll(filter: GoalQueryDto) {
    const goals = await this.goals.find({
      where: {
        ...(filter.employeeId !== undefined && { userId: filter.employeeId }),
        ...(filter.status && { status: filter.status }),
      },
      relations: { user: { profile: true } },
      order: { id: 'DESC' },
    });
    return this.withChildren(goals);
  }

  async findOne(id: number) {
    const goal = await this.getOrFail(id);
    return (await this.withChildren([goal]))[0];
  }

  async create(dto: CreateGoalDto, actor: AuthenticatedUser) {
    await assertEmployeeExists(this.users, dto.employeeId);
    const saved = await this.goals.save(
      this.goals.create({
        userId: dto.employeeId,
        title: dto.title,
        description: dto.description ?? null,
        targetDate: dto.targetDate ?? null,
        createdBy: actor.id,
      }),
    );
    if (dto.tasks?.length) {
      await this.tasks.save(
        dto.tasks.map((text) => this.tasks.create({ goalId: saved.id, text })),
      );
    }
    return this.findOne(saved.id);
  }

  async update(id: number, dto: UpdateGoalDto) {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException('Send at least one field to update');
    }
    const goal = await this.getOrFail(id);
    if (dto.title !== undefined) goal.title = dto.title;
    if (dto.description !== undefined) goal.description = dto.description;
    if (dto.targetDate !== undefined) goal.targetDate = dto.targetDate;
    await this.goals.save(goal);
    return this.findOne(id);
  }

  async updateStatus(id: number, dto: UpdateGoalStatusDto) {
    const goal = await this.getOrFail(id);
    if (dto.status !== goal.status && !TRANSITIONS[goal.status].includes(dto.status)) {
      throw new ConflictException(
        `A goal that is ${goal.status} cannot be changed to ${dto.status}`,
      );
    }
    goal.status = dto.status;
    await this.goals.save(goal);
    return this.findOne(id);
  }

  async updateProgress(id: number, dto: UpdateGoalProgressDto) {
    const goal = await this.getOrFail(id);
    this.assertOpen(goal);
    if (await this.tasks.existsBy({ goalId: id })) {
      throw new ConflictException(
        'This goal has a to-do list; progress follows the finished tasks',
      );
    }
    goal.progress = dto.progress;
    await this.syncStatus(goal, dto.progress);
    return this.findOne(id);
  }

  async addTask(id: number, dto: CreateGoalTaskDto) {
    const goal = await this.getOrFail(id);
    this.assertOpen(goal);
    await this.tasks.save(this.tasks.create({ goalId: id, text: dto.text }));
    await this.syncFromTasks(goal);
    return this.findOne(id);
  }

  async updateTask(id: number, taskId: number, dto: UpdateGoalTaskDto) {
    if (dto.text === undefined && dto.done === undefined) {
      throw new BadRequestException('Send at least one field to update');
    }
    const goal = await this.getOrFail(id);
    this.assertOpen(goal);
    const task = await this.getTaskOrFail(id, taskId);
    if (dto.text !== undefined) task.text = dto.text;
    if (dto.done !== undefined) task.done = dto.done;
    await this.tasks.save(task);
    await this.syncFromTasks(goal);
    return this.findOne(id);
  }

  async removeTask(id: number, taskId: number) {
    const goal = await this.getOrFail(id);
    this.assertOpen(goal);
    const task = await this.getTaskOrFail(id, taskId);
    await this.tasks.remove(task);
    // With the last task gone, keep the progress the list had reached.
    const remaining = await this.tasks.findBy({ goalId: id });
    if (remaining.length === 0) {
      goal.progress = Math.min(goal.progress, 100);
      await this.goals.save(goal);
    } else {
      await this.syncFromTasks(goal);
    }
    return this.findOne(id);
  }

  async addComment(id: number, dto: CreateGoalCommentDto, actor: AuthenticatedUser) {
    await this.getOrFail(id);
    await this.comments.save(
      this.comments.create({ goalId: id, authorId: actor.id, text: dto.text }),
    );
    return this.findOne(id);
  }

  /** CANCELLED goals are frozen; everything else follows progress. */
  private assertOpen(goal: Goal) {
    if (goal.status === GoalStatus.CANCELLED) {
      throw new ConflictException('A cancelled goal cannot be changed');
    }
  }

  private async syncFromTasks(goal: Goal) {
    const tasks = await this.tasks.findBy({ goalId: goal.id });
    const progress = progressOf(goal, tasks);
    goal.progress = progress;
    await this.syncStatus(goal, progress);
  }

  private async syncStatus(goal: Goal, progress: number) {
    goal.status =
      progress >= 100
        ? GoalStatus.COMPLETED
        : progress > 0
          ? GoalStatus.IN_PROGRESS
          : GoalStatus.NOT_STARTED;
    await this.goals.save(goal);
  }

  private async withChildren(goals: Goal[]) {
    if (goals.length === 0) return [];
    const ids = goals.map((g) => g.id);
    const [tasks, comments] = await Promise.all([
      this.tasks.find({ where: { goalId: In(ids) }, order: { id: 'ASC' } }),
      this.comments.find({
        where: { goalId: In(ids) },
        relations: { author: { profile: true } },
        order: { id: 'ASC' },
      }),
    ]);
    return goals.map((goal) =>
      toResponse(
        goal,
        tasks.filter((t) => t.goalId === goal.id),
        comments.filter((c) => c.goalId === goal.id),
      ),
    );
  }

  private async getTaskOrFail(goalId: number, taskId: number) {
    const task = await this.tasks.findOneBy({ id: taskId, goalId });
    if (!task) throw new NotFoundException('Goal task not found');
    return task;
  }

  private async getOrFail(id: number): Promise<Goal> {
    const goal = await this.goals.findOne({
      where: { id },
      relations: { user: { profile: true } },
    });
    if (!goal) throw new NotFoundException('Goal not found');
    return goal;
  }
}
