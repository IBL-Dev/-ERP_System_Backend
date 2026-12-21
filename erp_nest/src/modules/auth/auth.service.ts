import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcrypt';
import type { Request } from 'express';
import { DataSource, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { Department } from '../departments/entities/department.entity.js';
import { Role } from '../roles/entities/role.entity.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import { UserProfile } from '../users/entities/user-profile.entity.js';
import { User } from '../users/entities/user.entity.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';

export const BCRYPT_SALT_ROUNDS = 12;

/** Roles that only a super_admin may hand out. */
const PRIVILEGED_ROLES: string[] = [RoleName.SUPER_ADMIN, RoleName.ADMIN];

/** MySQL error code for a duplicate unique key (e.g. users.email). */
const MYSQL_DUPLICATE_ENTRY = 'ER_DUP_ENTRY';

/** Never contains password_hash. */
export interface UserResponse {
  id: number;
  email: string;
  isActive: boolean;
  role: { id: number; name: string };
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  department: { id: number; name: string } | null;
  hireDate: string | null;
}

/** Maps a user loaded with role + profile.department to the API shape. */
export function toUserResponse(user: User): UserResponse {
  const { profile } = user;
  return {
    id: user.id,
    email: user.email,
    isActive: user.isActive,
    role: { id: user.role.id, name: user.role.name },
    firstName: profile?.firstName ?? null,
    lastName: profile?.lastName ?? null,
    phone: profile?.phone ?? null,
    department: profile?.department
      ? { id: profile.department.id, name: profile.department.name }
      : null,
    hireDate: profile?.hireDate ?? null,
  };
}

@Injectable()
export class AuthService {
  /**
   * Compared against when the email does not exist, so a login for an
   * unknown email takes as long as one for a real email (no user enumeration
   * through response time).
   */
  private readonly dummyHash = bcrypt.hashSync(
    'not-a-real-password',
    BCRYPT_SALT_ROUNDS,
  );

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(Department)
    private readonly departments: Repository<Department>,
  ) {}

  async login(dto: LoginDto, request: Request): Promise<UserResponse> {
    // password_hash is select:false on the entity, so it is requested here.
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email: dto.email })
      .getOne();

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user?.passwordHash ?? this.dummyHash,
    );

    if (!user || !passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new ForbiddenException(
        'This account is inactive. Please contact an administrator.',
      );
    }

    // A fresh session id after login prevents session fixation.
    await new Promise<void>((resolve, reject) =>
      request.session.regenerate((err) => (err ? reject(err) : resolve())),
    );
    request.session.userId = user.id;
    await new Promise<void>((resolve, reject) =>
      request.session.save((err) => (err ? reject(err) : resolve())),
    );

    await this.users.update(user.id, { lastLoginAt: new Date() });

    return this.getUserResponse(user.id);
  }

  async logout(request: Request): Promise<void> {
    await new Promise<void>((resolve, reject) =>
      request.session.destroy((err) => (err ? reject(err) : resolve())),
    );
  }

  async register(
    dto: RegisterDto,
    actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    const role = await this.roles.findOneBy({ id: dto.roleId });
    if (!role) {
      throw new BadRequestException('roleId does not exist');
    }

    // Only a super_admin can create admin / super_admin accounts.
    if (
      PRIVILEGED_ROLES.includes(role.name) &&
      actor.role !== RoleName.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'Only a super_admin can create admin or super_admin accounts',
      );
    }

    if (dto.departmentId !== undefined) {
      const department = await this.departments.existsBy({
        id: dto.departmentId,
      });
      if (!department) {
        throw new BadRequestException('departmentId does not exist');
      }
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
          }),
        );

        return user.id;
      });

      return await this.getUserResponse(userId);
    } catch (error) {
      // Two admins creating the same email at the same moment.
      if ((error as { code?: string }).code === MYSQL_DUPLICATE_ENTRY) {
        throw new ConflictException('A user with this email already exists');
      }
      throw error;
    }
  }

  async getUserResponse(userId: number): Promise<UserResponse> {
    const user = await this.users.findOne({
      where: { id: userId },
      relations: { role: true, profile: { department: true } },
    });

    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    return toUserResponse(user);
  }
}
