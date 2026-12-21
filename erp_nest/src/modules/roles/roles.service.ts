import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { CreateRoleDto } from './dto/create-role.dto.js';
import { Role } from './entities/role.entity.js';
import { RoleName } from './enums/role-name.enum.js';

/** MySQL error code for a duplicate unique key (roles.name). */
const MYSQL_DUPLICATE_ENTRY = 'ER_DUP_ENTRY';

const SYSTEM_ROLE_NAMES = Object.values(RoleName).map((name) =>
  name.toLowerCase(),
);

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role) private readonly roles: Repository<Role>,
  ) {}

  /** Every role, by id. */
  findAll(): Promise<Role[]> {
    return this.roles.find({ order: { id: 'ASC' } });
  }

  /**
   * Creates a role. A role is only a name: it gets no access by itself,
   * because routes list the roles they allow with @Roles().
   */
  async create(dto: CreateRoleDto): Promise<Role> {
    if (SYSTEM_ROLE_NAMES.includes(dto.name.toLowerCase())) {
      throw new ConflictException(
        `"${dto.name}" is a system role and cannot be created again`,
      );
    }

    // Case-insensitive, so "Sales_Lead" and "sales_lead" count as the same.
    const duplicate = await this.roles
      .createQueryBuilder('role')
      .where('LOWER(role.name) = LOWER(:name)', { name: dto.name })
      .getExists();
    if (duplicate) {
      throw new ConflictException('A role with this name already exists');
    }

    try {
      return await this.roles.save(this.roles.create({ name: dto.name }));
    } catch (error) {
      // Two super admins creating the same role at the same moment.
      if ((error as { code?: string }).code === MYSQL_DUPLICATE_ENTRY) {
        throw new ConflictException('A role with this name already exists');
      }
      throw error;
    }
  }
}
