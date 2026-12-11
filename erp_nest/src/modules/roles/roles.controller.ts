import { Body, Controller, Post, UseGuards } from '@nestjs/common';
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

  /** POST /api/roles */
  @Post()
  async create(@Body() dto: CreateRoleDto) {
    const role = await this.rolesService.create(dto);
    return {
      message: 'Role created successfully',
      role: { id: role.id, name: role.name },
    };
  }
}
