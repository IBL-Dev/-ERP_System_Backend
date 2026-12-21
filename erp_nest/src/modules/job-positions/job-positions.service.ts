import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { isDuplicateEntry } from '../../common/utils/person.js';
import { Department } from '../departments/entities/department.entity.js';
import { UserProfile } from '../users/entities/user-profile.entity.js';
import type {
  CreateJobPositionDto,
  UpdateJobPositionDto,
} from './dto/job-position.dto.js';
import { JobPosition } from './entities/job-position.entity.js';
import type { PayGrade } from './entities/job-position.entity.js';

export interface JobPositionResponse {
  id: number;
  name: string;
  departmentId: number;
  description: string | null;
  payGrade: PayGrade;
}

const toResponse = (p: JobPosition): JobPositionResponse => ({
  id: p.id,
  name: p.name,
  departmentId: p.departmentId,
  description: p.description,
  payGrade: p.payGrade,
});

const DUPLICATE = 'This department already has a position with this name';

@Injectable()
export class JobPositionsService {
  constructor(
    @InjectRepository(JobPosition)
    private readonly positions: Repository<JobPosition>,
    @InjectRepository(Department)
    private readonly departments: Repository<Department>,
    @InjectRepository(UserProfile)
    private readonly profiles: Repository<UserProfile>,
  ) {}

  async findAll(): Promise<JobPositionResponse[]> {
    const rows = await this.positions.find({
      order: { departmentId: 'ASC', name: 'ASC' },
    });
    return rows.map(toResponse);
  }

  async findOne(id: number): Promise<JobPositionResponse> {
    return toResponse(await this.getOrFail(id));
  }

  async create(dto: CreateJobPositionDto): Promise<JobPositionResponse> {
    await this.assertDepartment(dto.departmentId);
    await this.assertNameFree(dto.departmentId, dto.name);
    try {
      const saved = await this.positions.save(
        this.positions.create({
          name: dto.name,
          departmentId: dto.departmentId,
          description: dto.description ?? null,
          payGrade: dto.payGrade ?? 'staff',
        }),
      );
      return toResponse(saved);
    } catch (error) {
      throw isDuplicateEntry(error) ? new ConflictException(DUPLICATE) : error;
    }
  }

  async update(
    id: number,
    dto: UpdateJobPositionDto,
  ): Promise<JobPositionResponse> {
    const position = await this.getOrFail(id);
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException('Send at least one field to update');
    }
    const departmentId = dto.departmentId ?? position.departmentId;
    const name = dto.name ?? position.name;
    if (dto.departmentId !== undefined) {
      await this.assertDepartment(dto.departmentId);
    }
    if (departmentId !== position.departmentId || name !== position.name) {
      await this.assertNameFree(departmentId, name, id);
    }
    position.departmentId = departmentId;
    position.name = name;
    if (dto.description !== undefined) position.description = dto.description;
    if (dto.payGrade !== undefined) position.payGrade = dto.payGrade;
    try {
      return toResponse(await this.positions.save(position));
    } catch (error) {
      throw isDuplicateEntry(error) ? new ConflictException(DUPLICATE) : error;
    }
  }

  /** Only a position nobody holds can be deleted. */
  async remove(id: number): Promise<void> {
    await this.getOrFail(id);
    if (await this.profiles.existsBy({ positionId: id })) {
      throw new ConflictException(
        'Employees still hold this position; move them first',
      );
    }
    await this.positions.delete(id);
  }

  private async getOrFail(id: number): Promise<JobPosition> {
    const position = await this.positions.findOneBy({ id });
    if (!position) throw new NotFoundException('Job position not found');
    return position;
  }

  private async assertDepartment(id: number) {
    if (!(await this.departments.existsBy({ id }))) {
      throw new BadRequestException('departmentId does not exist');
    }
  }

  private async assertNameFree(
    departmentId: number,
    name: string,
    exceptId?: number,
  ) {
    const found = await this.positions.findOneBy({ departmentId, name });
    if (found && found.id !== exceptId) throw new ConflictException(DUPLICATE);
  }
}
