import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { isDuplicateEntry } from '../../common/utils/person.js';
import { UserProfile } from '../users/entities/user-profile.entity.js';
import type {
  CreateDepartmentDto,
  UpdateDepartmentDto,
} from './dto/department.dto.js';
import { Department } from './entities/department.entity.js';

export interface DepartmentResponse {
  id: number;
  name: string;
  code: string | null;
  description: string | null;
  managerId: number | null;
}

const toResponse = ({
  id,
  name,
  code,
  description,
  managerId,
}: Department): DepartmentResponse => ({
  id,
  name,
  code,
  description,
  managerId,
});

@Injectable()
export class DepartmentsService {
  constructor(
    private readonly config: ConfigService,
    @InjectRepository(Department)
    private readonly departments: Repository<Department>,
    @InjectRepository(UserProfile)
    private readonly profiles: Repository<UserProfile>,
  ) {}

  /** Every department, sorted by name (also feeds the department dropdowns). */
  async findAll(): Promise<DepartmentResponse[]> {
    const rows = await this.departments.find({ order: { name: 'ASC' } });
    return rows.map(toResponse);
  }

  async findOne(id: number): Promise<DepartmentResponse> {
    return toResponse(await this.getOrFail(id));
  }

  async create(dto: CreateDepartmentDto): Promise<DepartmentResponse> {
    await this.assertNameFree(dto.name);
    if (dto.code !== undefined) await this.assertCodeFree(dto.code);
    if (dto.managerId !== undefined) await this.assertManager(dto.managerId);
    try {
      const saved = await this.departments.save(
        this.departments.create({
          name: dto.name,
          code: dto.code ?? null,
          description: dto.description ?? null,
          managerId: dto.managerId ?? null,
        }),
      );
      return toResponse(saved);
    } catch (error) {
      throw this.duplicateOrRethrow(error);
    }
  }

  async update(
    id: number,
    dto: UpdateDepartmentDto,
  ): Promise<DepartmentResponse> {
    if (
      dto.name === undefined &&
      dto.description === undefined &&
      dto.code === undefined &&
      dto.managerId === undefined
    ) {
      throw new BadRequestException('Send at least one field to update');
    }
    const department = await this.getOrFail(id);
    if (dto.name !== undefined && dto.name !== department.name) {
      await this.assertNameFree(dto.name, id);
      department.name = dto.name;
    }
    if (dto.description !== undefined) {
      department.description = dto.description;
    }
    if (dto.code !== undefined && dto.code !== department.code) {
      await this.assertCodeFree(dto.code, id);
      department.code = dto.code;
    }
    if (dto.managerId !== undefined) {
      await this.assertManager(dto.managerId);
      department.managerId = dto.managerId;
    }
    try {
      return toResponse(await this.departments.save(department));
    } catch (error) {
      throw this.duplicateOrRethrow(error);
    }
  }

  /** Only a department that nobody belongs to can be deleted. */
  async remove(id: number): Promise<void> {
    await this.getOrFail(id);
    if (id === this.config.getOrThrow<number>('app.adminDepartmentId')) {
      throw new ConflictException(
        'The Administration department cannot be deleted',
      );
    }
    if (await this.profiles.existsBy({ departmentId: id })) {
      throw new ConflictException(
        'This department still has employees; move them first',
      );
    }
    await this.departments.delete(id);
  }

  private async getOrFail(id: number): Promise<Department> {
    const department = await this.departments.findOneBy({ id });
    if (!department) throw new NotFoundException('Department not found');
    return department;
  }

  private async assertNameFree(name: string, exceptId?: number) {
    const found = await this.departments.findOneBy({ name });
    if (found && found.id !== exceptId) {
      throw new ConflictException('A department with this name already exists');
    }
  }

  private async assertCodeFree(code: string, exceptId?: number) {
    const found = await this.departments.findOneBy({ code });
    if (found && found.id !== exceptId) {
      throw new ConflictException('A department with this code already exists');
    }
  }

  private async assertManager(userId: number) {
    if (!(await this.profiles.existsBy({ userId }))) {
      throw new BadRequestException('The department head must be an employee');
    }
  }

  private duplicateOrRethrow(error: unknown): unknown {
    return isDuplicateEntry(error)
      ? new ConflictException('A department with this name or code already exists')
      : error;
  }
}
