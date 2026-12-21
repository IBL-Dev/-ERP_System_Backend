import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  assertDateOrder,
  assertEmployeeExists,
  personRef,
} from '../../common/utils/person.js';
import { User } from '../users/entities/user.entity.js';
import type {
  CreateLeaveDto,
  LeaveDecisionDto,
  LeaveQueryDto,
  UpdateLeaveDto,
} from './dto/leave.dto.js';
import { LeaveRequest, LeaveStatus } from './entities/leave-request.entity.js';

const toResponse = (leave: LeaveRequest) => ({
  id: leave.id,
  employee: personRef(leave.user),
  leaveType: leave.leaveType,
  startDate: leave.startDate,
  endDate: leave.endDate,
  reason: leave.reason,
  status: leave.status,
  requestedBy: leave.requestedBy,
  decidedBy: personRef(leave.decider),
  decidedAt: leave.decidedAt,
  decisionNote: leave.decisionNote,
  createdAt: leave.createdAt,
  updatedAt: leave.updatedAt,
});

/**
 * HR04. Workflow: PENDING -> APPROVED | REJECTED | CANCELLED. Every other
 * status is final. Nobody can approve or reject their own leave request.
 */
@Injectable()
export class LeaveService {
  constructor(
    @InjectRepository(LeaveRequest)
    private readonly leaves: Repository<LeaveRequest>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async findAll(filter: LeaveQueryDto) {
    if (filter.from && filter.to) assertDateOrder(filter.from, filter.to, 'from/to');
    const query = this.leaves
      .createQueryBuilder('lr')
      .innerJoinAndSelect('lr.user', 'user')
      .leftJoinAndSelect('user.profile', 'profile')
      .leftJoinAndSelect('lr.decider', 'decider')
      .leftJoinAndSelect('decider.profile', 'deciderProfile')
      .orderBy('lr.startDate', 'DESC')
      .addOrderBy('lr.id', 'DESC');
    if (filter.employeeId !== undefined) {
      query.andWhere('lr.userId = :employeeId', {
        employeeId: filter.employeeId,
      });
    }
    if (filter.status) query.andWhere('lr.status = :status', { status: filter.status });
    // Leave that overlaps the requested window.
    if (filter.from) query.andWhere('lr.endDate >= :from', { from: filter.from });
    if (filter.to) query.andWhere('lr.startDate <= :to', { to: filter.to });
    return (await query.getMany()).map(toResponse);
  }

  async findOne(id: number) {
    return toResponse(await this.getOrFail(id));
  }

  async create(dto: CreateLeaveDto, actor: AuthenticatedUser) {
    assertDateOrder(dto.startDate, dto.endDate, 'startDate/endDate');
    await assertEmployeeExists(this.users, dto.employeeId);
    await this.assertNoOverlap(dto.employeeId, dto.startDate, dto.endDate, [
      LeaveStatus.PENDING,
      LeaveStatus.APPROVED,
    ]);
    const saved = await this.leaves.save(
      this.leaves.create({
        userId: dto.employeeId,
        leaveType: dto.leaveType,
        startDate: dto.startDate,
        endDate: dto.endDate,
        reason: dto.reason ?? null,
        status: LeaveStatus.PENDING,
        requestedBy: actor.id,
      }),
    );
    return this.findOne(saved.id);
  }

  async update(id: number, dto: UpdateLeaveDto) {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException('Send at least one field to update');
    }
    const leave = await this.getOrFail(id);
    this.assertPending(leave, 'edited');
    const startDate = dto.startDate ?? leave.startDate;
    const endDate = dto.endDate ?? leave.endDate;
    assertDateOrder(startDate, endDate, 'startDate/endDate');
    await this.assertNoOverlap(
      leave.userId,
      startDate,
      endDate,
      [LeaveStatus.PENDING, LeaveStatus.APPROVED],
      id,
    );
    if (dto.leaveType !== undefined) leave.leaveType = dto.leaveType;
    leave.startDate = startDate;
    leave.endDate = endDate;
    if (dto.reason !== undefined) leave.reason = dto.reason;
    await this.leaves.save(leave);
    return this.findOne(id);
  }

  async approve(id: number, dto: LeaveDecisionDto, actor: AuthenticatedUser) {
    const leave = await this.getOrFail(id);
    this.assertCanDecide(leave, actor);
    // Validate before approving: the dates must be sane and must not collide
    // with leave that is already approved for the same employee.
    assertDateOrder(leave.startDate, leave.endDate, 'startDate/endDate');
    await this.assertNoOverlap(
      leave.userId,
      leave.startDate,
      leave.endDate,
      [LeaveStatus.APPROVED],
      id,
    );
    return this.decide(leave, LeaveStatus.APPROVED, dto, actor);
  }

  async reject(id: number, dto: LeaveDecisionDto, actor: AuthenticatedUser) {
    const leave = await this.getOrFail(id);
    this.assertCanDecide(leave, actor);
    return this.decide(leave, LeaveStatus.REJECTED, dto, actor);
  }

  async cancel(id: number) {
    const leave = await this.getOrFail(id);
    this.assertPending(leave, 'cancelled');
    leave.status = LeaveStatus.CANCELLED;
    await this.leaves.save(leave);
    return this.findOne(id);
  }

  private async decide(
    leave: LeaveRequest,
    status: LeaveStatus,
    dto: LeaveDecisionDto,
    actor: AuthenticatedUser,
  ) {
    // The WHERE on status makes two simultaneous decisions safe: only one wins.
    const result = await this.leaves.update(
      { id: leave.id, status: LeaveStatus.PENDING },
      {
        status,
        decidedBy: actor.id,
        decidedAt: new Date(),
        decisionNote: dto.note ?? null,
      },
    );
    if (result.affected === 0) {
      throw new ConflictException('This leave request was already decided');
    }
    return this.findOne(leave.id);
  }

  private assertCanDecide(leave: LeaveRequest, actor: AuthenticatedUser) {
    if (leave.userId === actor.id) {
      throw new ForbiddenException(
        'You cannot approve or reject your own leave request',
      );
    }
    this.assertPending(leave, 'decided');
  }

  private assertPending(leave: LeaveRequest, action: string) {
    if (leave.status !== LeaveStatus.PENDING) {
      throw new ConflictException(
        `Only a PENDING leave request can be ${action}; this one is ${leave.status}`,
      );
    }
  }

  private async assertNoOverlap(
    userId: number,
    startDate: string,
    endDate: string,
    statuses: LeaveStatus[],
    exceptId?: number,
  ) {
    const query = this.leaves
      .createQueryBuilder('lr')
      .where('lr.userId = :userId', { userId })
      .andWhere('lr.status IN (:...statuses)', { statuses })
      .andWhere('lr.startDate <= :endDate AND lr.endDate >= :startDate', {
        startDate,
        endDate,
      });
    if (exceptId !== undefined) query.andWhere('lr.id != :exceptId', { exceptId });
    if (await query.getExists()) {
      throw new ConflictException(
        'The dates overlap another pending or approved leave of this employee',
      );
    }
  }

  private async getOrFail(id: number): Promise<LeaveRequest> {
    const leave = await this.leaves.findOne({
      where: { id },
      relations: {
        user: { profile: true },
        decider: { profile: true },
      },
    });
    if (!leave) throw new NotFoundException('Leave request not found');
    return leave;
  }
}
