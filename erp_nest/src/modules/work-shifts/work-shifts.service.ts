import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { isDuplicateEntry } from '../../common/utils/person.js';
import type {
  CreateWorkShiftDto,
  UpdateWorkShiftDto,
} from './dto/work-shift.dto.js';
import { WorkShift } from './entities/work-shift.entity.js';

/** 'HH:mm' -> 'HH:mm:00' so the value matches what MySQL returns. */
const withSeconds = (time: string) => (time.length === 5 ? `${time}:00` : time);

@Injectable()
export class WorkShiftsService {
  constructor(
    @InjectRepository(WorkShift) private readonly shifts: Repository<WorkShift>,
  ) {}

  findAll(): Promise<WorkShift[]> {
    return this.shifts.find({ order: { startTime: 'ASC', name: 'ASC' } });
  }

  async findOne(id: number): Promise<WorkShift> {
    const shift = await this.shifts.findOneBy({ id });
    if (!shift) throw new NotFoundException('Work shift not found');
    return shift;
  }

  async create(dto: CreateWorkShiftDto): Promise<WorkShift> {
    const startTime = withSeconds(dto.startTime);
    const endTime = withSeconds(dto.endTime);
    this.assertTimes(startTime, endTime);
    await this.assertNameFree(dto.name);
    try {
      return await this.shifts.save(
        this.shifts.create({
          name: dto.name,
          startTime,
          endTime,
          description: dto.description ?? null,
          graceMinutes: dto.graceMinutes ?? 0,
        }),
      );
    } catch (error) {
      throw this.duplicateOrRethrow(error);
    }
  }

  async update(id: number, dto: UpdateWorkShiftDto): Promise<WorkShift> {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException('Send at least one field to update');
    }
    const shift = await this.findOne(id);
    if (dto.name !== undefined && dto.name !== shift.name) {
      await this.assertNameFree(dto.name, id);
      shift.name = dto.name;
    }
    if (dto.startTime !== undefined) shift.startTime = withSeconds(dto.startTime);
    if (dto.endTime !== undefined) shift.endTime = withSeconds(dto.endTime);
    this.assertTimes(shift.startTime, shift.endTime);
    if (dto.description !== undefined) shift.description = dto.description;
    if (dto.graceMinutes !== undefined) shift.graceMinutes = dto.graceMinutes;
    if (dto.isActive !== undefined) shift.isActive = dto.isActive;
    try {
      return await this.shifts.save(shift);
    } catch (error) {
      throw this.duplicateOrRethrow(error);
    }
  }

  private assertTimes(start: string, end: string) {
    if (start === end) {
      throw new BadRequestException('startTime and endTime must be different');
    }
  }

  private async assertNameFree(name: string, exceptId?: number) {
    const found = await this.shifts.findOneBy({ name });
    if (found && found.id !== exceptId) {
      throw new ConflictException('A work shift with this name already exists');
    }
  }

  private duplicateOrRethrow(error: unknown): unknown {
    return isDuplicateEntry(error)
      ? new ConflictException('A work shift with this name already exists')
      : error;
  }
}
