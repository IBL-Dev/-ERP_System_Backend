import {
  BadRequestException,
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
import { WorkShift } from '../work-shifts/entities/work-shift.entity.js';
import type {
  AttendanceQueryDto,
  CreateAttendanceDto,
  UpdateAttendanceDto,
} from './dto/attendance.dto.js';
import { AttendanceRecord } from './entities/attendance-record.entity.js';

const withSeconds = (time: string) => (time.length === 5 ? `${time}:00` : time);

const toResponse = (record: AttendanceRecord) => ({
  id: record.id,
  employee: personRef(record.user),
  workDate: record.workDate,
  checkIn: record.checkIn,
  checkOut: record.checkOut,
  status: record.status,
  notes: record.notes,
  shiftId: record.shiftId,
  overtimeMinutes: record.overtimeMinutes,
  recordedBy: record.recordedBy,
  createdAt: record.createdAt,
  updatedAt: record.updatedAt,
});

@Injectable()
export class AttendanceService {
  constructor(
    @InjectRepository(AttendanceRecord)
    private readonly records: Repository<AttendanceRecord>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(WorkShift)
    private readonly shifts: Repository<WorkShift>,
  ) {}

  async findAll(filter: AttendanceQueryDto) {
    if (filter.from && filter.to) assertDateOrder(filter.from, filter.to, 'from/to');
    const query = this.records
      .createQueryBuilder('record')
      .innerJoinAndSelect('record.user', 'user')
      .leftJoinAndSelect('user.profile', 'profile')
      .orderBy('record.workDate', 'DESC')
      .addOrderBy('record.id', 'DESC');
    if (filter.employeeId !== undefined) {
      query.andWhere('record.userId = :employeeId', {
        employeeId: filter.employeeId,
      });
    }
    if (filter.from) query.andWhere('record.workDate >= :from', { from: filter.from });
    if (filter.to) query.andWhere('record.workDate <= :to', { to: filter.to });
    if (filter.status) query.andWhere('record.status = :status', { status: filter.status });
    return (await query.getMany()).map(toResponse);
  }

  async findOne(id: number) {
    return toResponse(await this.getOrFail(id));
  }

  async create(dto: CreateAttendanceDto, actor: AuthenticatedUser) {
    await assertEmployeeExists(this.users, dto.employeeId);
    const checkIn = dto.checkIn ? withSeconds(dto.checkIn) : null;
    const checkOut = dto.checkOut ? withSeconds(dto.checkOut) : null;
    this.assertTimes(checkIn, checkOut);
    await this.assertShift(dto.shiftId);

    if (
      await this.records.existsBy({
        userId: dto.employeeId,
        workDate: dto.workDate,
      })
    ) {
      throw new ConflictException(
        'Attendance is already recorded for this employee on this date',
      );
    }
    try {
      const saved = await this.records.save(
        this.records.create({
          userId: dto.employeeId,
          workDate: dto.workDate,
          checkIn,
          checkOut,
          status: dto.status,
          notes: dto.notes ?? null,
          shiftId: dto.shiftId ?? null,
          overtimeMinutes: dto.overtimeMinutes ?? null,
          recordedBy: actor.id,
        }),
      );
      return this.findOne(saved.id);
    } catch (error) {
      if (isDuplicateEntry(error)) {
        throw new ConflictException(
          'Attendance is already recorded for this employee on this date',
        );
      }
      throw error;
    }
  }

  async update(id: number, dto: UpdateAttendanceDto) {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException('Send at least one field to update');
    }
    const record = await this.getOrFail(id);
    if (dto.checkIn !== undefined) {
      record.checkIn = dto.checkIn === null ? null : withSeconds(dto.checkIn);
    }
    if (dto.checkOut !== undefined) {
      record.checkOut = dto.checkOut === null ? null : withSeconds(dto.checkOut);
    }
    this.assertTimes(record.checkIn, record.checkOut);
    if (dto.status !== undefined) record.status = dto.status;
    if (dto.notes !== undefined) record.notes = dto.notes || null;
    if (dto.shiftId !== undefined) {
      await this.assertShift(dto.shiftId);
      record.shiftId = dto.shiftId;
    }
    if (dto.overtimeMinutes !== undefined) {
      record.overtimeMinutes = dto.overtimeMinutes;
    }
    await this.records.save(record);
    return this.findOne(id);
  }

  private async assertShift(id?: number) {
    if (id !== undefined && !(await this.shifts.existsBy({ id }))) {
      throw new BadRequestException('shiftId does not exist');
    }
  }

  private assertTimes(checkIn: string | null, checkOut: string | null) {
    if (checkIn && checkOut && checkOut <= checkIn) {
      throw new BadRequestException('checkOut must be later than checkIn');
    }
  }

  private async getOrFail(id: number): Promise<AttendanceRecord> {
    const record = await this.records.findOne({
      where: { id },
      relations: { user: { profile: true } },
    });
    if (!record) throw new NotFoundException('Attendance record not found');
    return record;
  }
}
