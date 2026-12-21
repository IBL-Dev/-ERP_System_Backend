import {
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  assertDateOrder,
  assertEmployeeExists,
  isDuplicateEntry,
  personRef,
} from '../../common/utils/person.js';
import { User } from '../users/entities/user.entity.js';
import type {
  CreateOvertimeDto,
  OvertimeQueryDto,
  UpdateOvertimeDto,
} from './dto/overtime.dto.js';
import {
  OvertimeRecord,
  OvertimeStatus,
} from './entities/overtime-record.entity.js';

const DUPLICATE = 'Overtime is already recorded for this employee on this date';

const toResponse = (record: OvertimeRecord) => ({
  id: record.id,
  employee: personRef(record.user),
  workDate: record.workDate,
  hours: record.hours,
  reason: record.reason,
  rate: record.rate,
  totalAmount:
    record.rate === null ? null : Math.round(record.hours * record.rate * 100) / 100,
  status: record.status,
  approvedBy: personRef(record.approver),
  recordedBy: record.recordedBy,
  createdAt: record.createdAt,
  updatedAt: record.updatedAt,
});

/** HR12. Overtime records with an approve / reject decision. */
@Injectable()
export class OvertimeService {
  constructor(
    @InjectRepository(OvertimeRecord)
    private readonly records: Repository<OvertimeRecord>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async findAll(filter: OvertimeQueryDto) {
    if (filter.from && filter.to) assertDateOrder(filter.from, filter.to, 'from/to');
    const query = this.records
      .createQueryBuilder('record')
      .innerJoinAndSelect('record.user', 'user')
      .leftJoinAndSelect('user.profile', 'profile')
      .leftJoinAndSelect('record.approver', 'approver')
      .leftJoinAndSelect('approver.profile', 'approverProfile')
      .orderBy('record.workDate', 'DESC')
      .addOrderBy('record.id', 'DESC');
    if (filter.employeeId !== undefined) {
      query.andWhere('record.userId = :employeeId', {
        employeeId: filter.employeeId,
      });
    }
    if (filter.from) query.andWhere('record.workDate >= :from', { from: filter.from });
    if (filter.to) query.andWhere('record.workDate <= :to', { to: filter.to });
    if (filter.status) {
      query.andWhere('record.status = :status', { status: filter.status });
    }
    return (await query.getMany()).map(toResponse);
  }

  async findOne(id: number) {
    return toResponse(await this.getOrFail(id));
  }

  async create(dto: CreateOvertimeDto, actor: AuthenticatedUser) {
    await assertEmployeeExists(this.users, dto.employeeId);
    if (
      await this.records.existsBy({
        userId: dto.employeeId,
        workDate: dto.workDate,
      })
    ) {
      throw new ConflictException(DUPLICATE);
    }
    try {
      const saved = await this.records.save(
        this.records.create({
          userId: dto.employeeId,
          workDate: dto.workDate,
          hours: dto.hours,
          reason: dto.reason ?? null,
          rate: dto.rate ?? null,
          recordedBy: actor.id,
          ...this.decision(dto.status, dto.employeeId, actor),
        }),
      );
      return this.findOne(saved.id);
    } catch (error) {
      if (isDuplicateEntry(error)) throw new ConflictException(DUPLICATE);
      throw error;
    }
  }

  async update(id: number, dto: UpdateOvertimeDto, actor: AuthenticatedUser) {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException('Send at least one field to update');
    }
    const record = await this.getOrFail(id);
    if (dto.workDate !== undefined && dto.workDate !== record.workDate) {
      const taken = await this.records.existsBy({
        userId: record.userId,
        workDate: dto.workDate,
      });
      if (taken) throw new ConflictException(DUPLICATE);
      record.workDate = dto.workDate;
    }
    if (dto.hours !== undefined) record.hours = dto.hours;
    if (dto.reason !== undefined) record.reason = dto.reason;
    if (dto.rate !== undefined) record.rate = dto.rate;
    if (dto.status !== undefined && dto.status !== record.status) {
      Object.assign(record, this.decision(dto.status, record.userId, actor));
    }
    await this.records.save(record);
    return this.findOne(id);
  }

  /** Approve or reject on behalf of the caller. Nobody decides their own overtime. */
  async decide(id: number, status: OvertimeStatus, actor: AuthenticatedUser) {
    const record = await this.getOrFail(id);
    Object.assign(record, this.decision(status, record.userId, actor));
    await this.records.save(record);
    return this.findOne(id);
  }

  private decision(
    status: OvertimeStatus | undefined,
    employeeId: number,
    actor: AuthenticatedUser,
  ) {
    if (status === undefined || status === OvertimeStatus.PENDING) {
      return {
        status: OvertimeStatus.PENDING,
        approvedBy: null,
        decidedAt: null,
      };
    }
    if (employeeId === actor.id) {
      throw new ForbiddenException('You cannot decide your own overtime');
    }
    return { status, approvedBy: actor.id, decidedAt: new Date() };
  }

  private async getOrFail(id: number): Promise<OvertimeRecord> {
    const record = await this.records.findOne({
      where: { id },
      relations: {
        user: { profile: true },
        approver: { profile: true },
      },
    });
    if (!record) throw new NotFoundException('Overtime record not found');
    return record;
  }
}
