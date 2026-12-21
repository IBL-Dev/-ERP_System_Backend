import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { assertEmployeeExists, personRef } from '../../common/utils/person.js';
import { User } from '../users/entities/user.entity.js';
import type {
  CreateGoalDto,
  GoalQueryDto,
  UpdateGoalDto,
  UpdateGoalStatusDto,
} from './dto/goal.dto.js';
import { Goal, GoalStatus } from './entities/goal.entity.js';

const toResponse = (goal: Goal) => ({
  id: goal.id,
  employee: personRef(goal.user),
  title: goal.title,
  description: goal.description,
  targetDate: goal.targetDate,
  status: goal.status,
  createdBy: goal.createdBy,
  createdAt: goal.createdAt,
  updatedAt: goal.updatedAt,
});

/** Statuses a goal may move to. COMPLETED and CANCELLED are final. */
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
    return goals.map(toResponse);
  }

  async findOne(id: number) {
    return toResponse(await this.getOrFail(id));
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

  private async getOrFail(id: number): Promise<Goal> {
    const goal = await this.goals.findOne({
      where: { id },
      relations: { user: { profile: true } },
    });
    if (!goal) throw new NotFoundException('Goal not found');
    return goal;
  }
}
