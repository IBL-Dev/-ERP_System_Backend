import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { HR_STAFF } from '../../common/hr-access.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { CreateRoleDto } from './dto/create-role.dto.js';
import { RoleName } from './enums/role-name.enum.js';
import { RolesService } from './roles.service.js';

/** HR10 - Create New Role. Super Admin only (admin gets 403). */
@Controller('api/roles')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(RoleName.SUPER_ADMIN)
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  /**
   * GET /api/roles - the roles an employee can be given (feeds the Add
   * employee form). admin and super_admin are never listed; only Admin and
   * Super Admin are offered Hr_manager, the same rule EmployeesService enforces.
   */
  @Get()
  @Roles(...HR_STAFF)
  async findAll(@CurrentUser() actor: AuthenticatedUser) {
    const actorIsAdmin =
      actor.role === RoleName.SUPER_ADMIN || actor.role === RoleName.ADMIN;
    const blocked: string[] = [RoleName.SUPER_ADMIN, RoleName.ADMIN];
    if (!actorIsAdmin) blocked.push(RoleName.HR_MANAGER);
    const roles = await this.rolesService.findAll();
    return {
      roles: roles
        .filter((role) => !blocked.includes(role.name))
        .map((role) => ({ id: role.id, name: role.name })),
    };
  }

  /** POST /api/roles */
  @Post()
  @Roles(RoleName.SUPER_ADMIN)
  async create(@Body() dto: CreateRoleDto) {
    const role = await this.rolesService.create(dto);
    return {
      message: 'Role created successfully',
      role: { id: role.id, name: role.name },
    };
  }
}
