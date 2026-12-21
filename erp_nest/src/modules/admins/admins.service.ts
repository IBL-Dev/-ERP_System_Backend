import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { AuthService } from '../auth/auth.service.js';
import { toUserResponse } from '../auth/auth.service.js';
import type { UserResponse } from '../auth/auth.service.js';
import { Department } from '../departments/entities/department.entity.js';
import { Role } from '../roles/entities/role.entity.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import { UserProfile } from '../users/entities/user-profile.entity.js';
import { User } from '../users/entities/user.entity.js';
import type { CreateAdminDto } from './dto/create-admin.dto.js';
import type { UpdateAdminDto } from './dto/update-admin.dto.js';

/** Super Admin operations on admin accounts. */
@Injectable()
export class AdminsService {
  constructor(
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
    private readonly authService: AuthService,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(Department)
    private readonly departments: Repository<Department>,
  ) {}

  /** All admin accounts (never super_admin or any other role), oldest first. */
  async findAll(): Promise<UserResponse[]> {
    const admins = await this.users.find({
      where: { role: { name: RoleName.ADMIN } },
      relations: { role: true, profile: { department: true } },
      order: { id: 'ASC' },
    });
    return admins.map(toUserResponse);
  }

  /**
   * Creates an admin account. The existing AuthService.register does the
   * work (email check, bcrypt hash, user + profile in one transaction,
   * created_by = actor); this method only fixes the role to "admin" and the
   * department to the Administration department, so a client can choose
   * neither.
   */
  async create(
    dto: CreateAdminDto,
    actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    const adminRole = await this.roles.findOneBy({ name: RoleName.ADMIN });
    // MySQL compares case-insensitively, so check the exact spelling too.
    if (adminRole?.name !== RoleName.ADMIN) {
      throw new InternalServerErrorException(
        `Role "${RoleName.ADMIN}" was not found in the roles table`,
      );
    }

    return this.authService.register(
      {
        ...dto,
        roleId: adminRole.id,
        departmentId: this.config.getOrThrow<number>('app.adminDepartmentId'),
      },
      actor,
    );
  }

  /**
   * Updates the profile of an existing admin. Never touches the password,
   * email or role, and never touches a super_admin account.
   */
  async update(id: number, dto: UpdateAdminDto): Promise<UserResponse> {
    const { isActive, ...profileInput } = dto;
    const profileChanges = Object.fromEntries(
      Object.entries(profileInput).filter(([, value]) => value !== undefined),
    );

    if (isActive === undefined && Object.keys(profileChanges).length === 0) {
      throw new BadRequestException('Send at least one field to update');
    }

    const target = await this.users.findOne({
      where: { id },
      relations: { role: true },
    });
    if (!target) {
      throw new NotFoundException('Admin account not found');
    }
    if (target.role.name === RoleName.SUPER_ADMIN) {
      throw new ForbiddenException(
        'A super_admin account cannot be changed through this endpoint',
      );
    }
    if (target.role.name !== RoleName.ADMIN) {
      throw new NotFoundException('Admin account not found');
    }

    if (dto.departmentId !== undefined) {
      const exists = await this.departments.existsBy({ id: dto.departmentId });
      if (!exists) {
        throw new BadRequestException('departmentId does not exist');
      }
    }

    // User and profile are changed together or not at all.
    await this.dataSource.transaction(async (manager) => {
      if (isActive !== undefined) {
        await manager.update(User, { id }, { isActive });
      }
      if (Object.keys(profileChanges).length > 0) {
        const result = await manager.update(
          UserProfile,
          { userId: id },
          profileChanges,
        );
        if (result.affected === 0) {
          throw new NotFoundException('Admin profile not found');
        }
      }
    });

    return this.authService.getUserResponse(id);
  }
}
