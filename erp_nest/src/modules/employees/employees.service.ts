import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcrypt';
import { DataSource, In, Repository } from 'typeorm';
import { canSeeSalary } from '../../common/hr-access.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  assertEmployeeExists,
  isDuplicateEntry,
  personRef,
} from '../../common/utils/person.js';
import type { PersonRef } from '../../common/utils/person.js';
import { BCRYPT_SALT_ROUNDS } from '../auth/auth.service.js';
import { Department } from '../departments/entities/department.entity.js';
import { JobPosition } from '../job-positions/entities/job-position.entity.js';
import { Role } from '../roles/entities/role.entity.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import { UserProfile } from '../users/entities/user-profile.entity.js';
import type { UserProfileStatus } from '../users/enums/user-profile-status.enum.js';
import { User } from '../users/entities/user.entity.js';
import { WorkShift } from '../work-shifts/entities/work-shift.entity.js';
import type {
  CreateEmployeeDto,
  CreateSalaryChangeDto,
  EmployeeQueryDto,
  UpdateEmployeeDto,
} from './dto/employee.dto.js';
import type { ContractType } from './dto/employee.dto.js';
import { SalaryChange } from './entities/salary-change.entity.js';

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
  position: { id: number; name: string } | null;
  address: string | null;
  dateOfBirth: string | null;
  contract: {
    type: ContractType;
    start: string | null;
    end: string | null;
  } | null;
  /** Newest first. null when the caller may not see salaries. */
  salaryHistory:
    | { id: number; effectiveDate: string; amount: number; reason: string }[]
    | null;
  reportingManager: PersonRef | null;
  shift: { id: number; name: string; startTime: string; endTime: string } | null;
}

function toEmployee(
  user: User,
  salaryHistory: SalaryChange[] | null,
): EmployeeResponse {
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
    position: profile.position
      ? { id: profile.position.id, name: profile.position.name }
      : null,
    address: profile.address,
    dateOfBirth: profile.dateOfBirth,
    contract: profile.contractType
      ? {
          type: profile.contractType,
          start: profile.contractStart,
          end: profile.contractEnd,
        }
      : null,
    salaryHistory: salaryHistory
      ? salaryHistory.map((c) => ({
          id: c.id,
          effectiveDate: c.effectiveDate,
          amount: c.amount,
          reason: c.reason,
        }))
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
    @InjectRepository(JobPosition)
    private readonly positions: Repository<JobPosition>,
    @InjectRepository(SalaryChange)
    private readonly salaryChanges: Repository<SalaryChange>,
  ) {}

  async findAll(
    filter: EmployeeQueryDto,
    actor: AuthenticatedUser,
  ): Promise<EmployeeResponse[]> {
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
    const users = await query.getMany();
    const history = await this.salaryHistoryFor(
      users.map((u) => u.id),
      actor.role,
    );
    return users.map((u) => toEmployee(u, history?.get(u.id) ?? (history ? [] : null)));
  }

  async findOne(
    id: number,
    actor: AuthenticatedUser,
  ): Promise<EmployeeResponse> {
    const user = await this.baseQuery()
      .andWhere('user.id = :id', { id })
      .getOne();
    if (!user) throw new NotFoundException('Employee not found');
    const history = await this.salaryHistoryFor([id], actor.role);
    return toEmployee(user, history ? (history.get(id) ?? []) : null);
  }

  /**
   * Adds a salary change. The history is append-only: the newest effective
   * date is the current salary.
   */
  async addSalaryChange(
    id: number,
    dto: CreateSalaryChangeDto,
    actor: AuthenticatedUser,
  ): Promise<EmployeeResponse> {
    await this.findOne(id, actor);
    await this.salaryChanges.save(
      this.salaryChanges.create({
        userId: id,
        effectiveDate: dto.effectiveDate,
        amount: dto.amount,
        reason: dto.reason,
        recordedBy: actor.id,
      }),
    );
    return this.findOne(id, actor);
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
    await this.assertPosition(dto.positionId);
    this.assertContractDates(dto.contractStart, dto.contractEnd);
    if (dto.salary !== undefined && !canSeeSalary(actor.role)) {
      throw new ForbiddenException('You cannot set a salary');
    }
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
            positionId: dto.positionId ?? null,
            address: dto.address ?? null,
            dateOfBirth: dto.dateOfBirth ?? null,
            contractType: dto.contractType ?? null,
            contractStart: dto.contractStart ?? null,
            contractEnd: dto.contractEnd ?? null,
          }),
        );
        if (dto.salary !== undefined) {
          await manager.save(
            manager.create(SalaryChange, {
              userId: user.id,
              effectiveDate:
                dto.hireDate ?? new Date().toISOString().slice(0, 10),
              amount: dto.salary,
              reason: 'Starting salary',
              recordedBy: actor.id,
            }),
          );
        }
        return user.id;
      });
      return await this.findOne(userId, actor);
    } catch (error) {
      if (isDuplicateEntry(error)) {
        throw new ConflictException('A user with this email already exists');
      }
      throw error;
    }
  }

  async update(
    id: number,
    dto: UpdateEmployeeDto,
    actor: AuthenticatedUser,
  ): Promise<EmployeeResponse> {
    const changes = Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined),
    );
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('Send at least one field to update');
    }
    const current = await this.findOne(id, actor); // 404 for a missing user and for admin accounts

    await this.assertDepartment(dto.departmentId);
    if (dto.positionId) await this.assertPosition(dto.positionId);
    this.assertContractDates(
      dto.contractStart ?? current.contract?.start ?? undefined,
      dto.contractEnd === undefined
        ? (current.contract?.end ?? undefined)
        : (dto.contractEnd ?? undefined),
    );
    if (dto.shiftId) await this.assertShift(dto.shiftId);
    if (dto.reportingManagerId) {
      await this.assertNoReportingLoop(id, dto.reportingManagerId);
    }

    await this.profiles.update({ userId: id }, changes);
    return this.findOne(id, actor);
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

  private async assertPosition(id?: number) {
    if (id !== undefined && !(await this.positions.existsBy({ id }))) {
      throw new BadRequestException('positionId does not exist');
    }
  }

  private assertContractDates(start?: string, end?: string) {
    if (start && end && end < start) {
      throw new BadRequestException(
        'The contract end must not be before its start',
      );
    }
  }

  /** null when the caller may not see salaries; otherwise newest first per user. */
  private async salaryHistoryFor(
    ids: number[],
    role: AuthenticatedUser['role'],
  ): Promise<Map<number, SalaryChange[]> | null> {
    if (!canSeeSalary(role)) return null;
    const map = new Map<number, SalaryChange[]>();
    if (ids.length === 0) return map;
    const rows = await this.salaryChanges.find({
      where: { userId: In(ids) },
      order: { effectiveDate: 'DESC', id: 'DESC' },
    });
    for (const row of rows) {
      const list = map.get(row.userId) ?? [];
      list.push(row);
      map.set(row.userId, list);
    }
    return map;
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
      .leftJoinAndSelect('profile.position', 'position')
      .leftJoinAndSelect('profile.reportingManager', 'manager')
      .leftJoinAndSelect('manager.profile', 'managerProfile')
      .where('role.name NOT IN (:...notEmployees)', {
        notEmployees: NOT_EMPLOYEES,
      });
  }
}
