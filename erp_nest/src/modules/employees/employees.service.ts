import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcrypt';
import { DataSource, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  assertEmployeeExists,
  isDuplicateEntry,
  personRef,
} from '../../common/utils/person.js';
import type { PersonRef } from '../../common/utils/person.js';
import { BCRYPT_SALT_ROUNDS } from '../auth/auth.service.js';
import { Department } from '../departments/entities/department.entity.js';
import { Role } from '../roles/entities/role.entity.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import { UserProfile } from '../users/entities/user-profile.entity.js';
import type { UserProfileStatus } from '../users/enums/user-profile-status.enum.js';
import { User } from '../users/entities/user.entity.js';
import { WorkShift } from '../work-shifts/entities/work-shift.entity.js';
import type {
  CreateEmployeeDto,
  EmployeeQueryDto,
  UpdateEmployeeDto,
} from './dto/employee.dto.js';

/** Admin and Super Admin accounts are managed through /api/admins, not here. */
const NOT_EMPLOYEES = [RoleName.SUPER_ADMIN, RoleName.ADMIN];

export interface EmployeeResponse {
  id: number;
  email: string;
  isActive: boolean;
  role: { id: number; name: string };
  firstName: string;
  lastName: string;
  phone: string | null;
  hireDate: string | null;
  status: UserProfileStatus;
  emergencyContact: string | null;
  department: { id: number; name: string } | null;
  reportingManager: PersonRef | null;
  shift: { id: number; name: string; startTime: string; endTime: string } | null;
}

function toEmployee(user: User): EmployeeResponse {
  const { profile } = user;
  return {
    id: user.id,
    email: user.email,
    isActive: user.isActive,
    role: { id: user.role.id, name: user.role.name },
    firstName: profile.firstName,
    lastName: profile.lastName,
    phone: profile.phone,
    hireDate: profile.hireDate,
    status: profile.status,
    emergencyContact: profile.emergencyContact,
    department: profile.department
      ? { id: profile.department.id, name: profile.department.name }
      : null,
    reportingManager: personRef(profile.reportingManager),
    shift: profile.shift
      ? {
          id: profile.shift.id,
          name: profile.shift.name,
          startTime: profile.shift.startTime,
          endTime: profile.shift.endTime,
        }
      : null,
  };
}

@Injectable()
export class EmployeesService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(UserProfile)
    private readonly profiles: Repository<UserProfile>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(Department)
    private readonly departments: Repository<Department>,
    @InjectRepository(WorkShift)
    private readonly shifts: Repository<WorkShift>,
  ) {}

  async findAll(filter: EmployeeQueryDto): Promise<EmployeeResponse[]> {
    const query = this.baseQuery().orderBy('user.id', 'ASC');
    if (filter.departmentId !== undefined) {
      query.andWhere('profile.departmentId = :departmentId', {
        departmentId: filter.departmentId,
      });
    }
    if (filter.reportingManagerId !== undefined) {
      query.andWhere('profile.reportingManagerId = :managerId', {
        managerId: filter.reportingManagerId,
      });
    }
    if (filter.status) {
      query.andWhere('profile.status = :status', { status: filter.status });
    }
    if (filter.search) {
      query.andWhere(
        `(user.email LIKE :search OR profile.firstName LIKE :search
          OR profile.lastName LIKE :search
          OR CONCAT(profile.firstName, ' ', profile.lastName) LIKE :search)`,
        { search: `%${filter.search}%` },
      );
    }
    return (await query.getMany()).map(toEmployee);
  }

  async findOne(id: number): Promise<EmployeeResponse> {
    const user = await this.baseQuery()
      .andWhere('user.id = :id', { id })
      .getOne();
    if (!user) throw new NotFoundException('Employee not found');
    return toEmployee(user);
  }

  async create(
    dto: CreateEmployeeDto,
    actor: AuthenticatedUser,
  ): Promise<EmployeeResponse> {
    const role = await this.roles.findOneBy({ id: dto.roleId });
    if (!role) throw new BadRequestException('roleId does not exist');
    this.assertRoleAllowed(role.name, actor);

    await this.assertDepartment(dto.departmentId);
    await this.assertShift(dto.shiftId);
    if (dto.reportingManagerId !== undefined) {
      await assertEmployeeExists(
        this.users,
        dto.reportingManagerId,
        'reportingManagerId',
      );
    }
    if (await this.users.existsBy({ email: dto.email })) {
      throw new ConflictException('A user with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);

    try {
      // User and profile are saved together or not at all.
      const userId = await this.dataSource.transaction(async (manager) => {
        const user = await manager.save(
          manager.create(User, {
            email: dto.email,
            passwordHash,
            roleId: role.id,
            isActive: true,
            createdBy: actor.id,
          }),
        );
        await manager.save(
          manager.create(UserProfile, {
            userId: user.id,
            firstName: dto.firstName,
            lastName: dto.lastName,
            phone: dto.phone ?? null,
            departmentId: dto.departmentId ?? null,
            hireDate: dto.hireDate ?? null,
            reportingManagerId: dto.reportingManagerId ?? null,
            shiftId: dto.shiftId ?? null,
            emergencyContact: dto.emergencyContact ?? null,
          }),
        );
        return user.id;
      });
      return await this.findOne(userId);
    } catch (error) {
      if (isDuplicateEntry(error)) {
        throw new ConflictException('A user with this email already exists');
      }
      throw error;
    }
  }

  async update(id: number, dto: UpdateEmployeeDto): Promise<EmployeeResponse> {
    const changes = Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined),
    );
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('Send at least one field to update');
    }
    await this.findOne(id); // 404 for a missing user and for admin accounts

    await this.assertDepartment(dto.departmentId);
    if (dto.shiftId) await this.assertShift(dto.shiftId);
    if (dto.reportingManagerId) {
      await this.assertNoReportingLoop(id, dto.reportingManagerId);
    }

    await this.profiles.update({ userId: id }, changes);
    return this.findOne(id);
  }

  /**
   * Nobody can hand out a role above their own through this API:
   * admin / super_admin accounts are created in /api/admins, and only
   * admin / super_admin may create an Hr_manager.
   */
  private assertRoleAllowed(roleName: string, actor: AuthenticatedUser) {
    const actorIsAdmin =
      actor.role === RoleName.SUPER_ADMIN || actor.role === RoleName.ADMIN;
    const blocked: string[] = [...NOT_EMPLOYEES];
    if (!actorIsAdmin) blocked.push(RoleName.HR_MANAGER);
    if (blocked.includes(roleName)) {
      throw new ForbiddenException(
        `You cannot create an employee with the role "${roleName}"`,
      );
    }
  }

  private async assertDepartment(id?: number) {
    if (id !== undefined && !(await this.departments.existsBy({ id }))) {
      throw new BadRequestException('departmentId does not exist');
    }
  }

  private async assertShift(id?: number) {
    if (id !== undefined && !(await this.shifts.existsBy({ id }))) {
      throw new BadRequestException('shiftId does not exist');
    }
  }

  /** The new reporting person must exist, and must not report to the employee. */
  private async assertNoReportingLoop(employeeId: number, managerId: number) {
    await assertEmployeeExists(this.users, managerId, 'reportingManagerId');
    let current: number | null = managerId;
    for (let depth = 0; current !== null && depth < 100; depth++) {
      if (current === employeeId) {
        throw new BadRequestException(
          'reportingManagerId would make the employee report to themselves',
        );
      }
      const profile = await this.profiles.findOne({
        where: { userId: current },
        select: { userId: true, reportingManagerId: true },
      });
      current = profile?.reportingManagerId ?? null;
    }
  }

  private baseQuery() {
    return this.users
      .createQueryBuilder('user')
      .innerJoinAndSelect('user.role', 'role')
      .innerJoinAndSelect('user.profile', 'profile')
      .leftJoinAndSelect('profile.department', 'department')
      .leftJoinAndSelect('profile.shift', 'shift')
      .leftJoinAndSelect('profile.reportingManager', 'manager')
      .leftJoinAndSelect('manager.profile', 'managerProfile')
      .where('role.name NOT IN (:...notEmployees)', {
        notEmployees: NOT_EMPLOYEES,
      });
  }
}
