import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import { AdminsService } from './admins.service.js';
import { CreateAdminDto } from './dto/create-admin.dto.js';
import { UpdateAdminDto } from './dto/update-admin.dto.js';

/** Every route here is for the Super Admin only (admin gets 403). */
@Controller('api/admins')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(RoleName.SUPER_ADMIN)
export class AdminsController {
  constructor(private readonly adminsService: AdminsService) {}

  /** GET /api/admins - list the admin accounts. */
  @Get()
  async findAll() {
    return { admins: await this.adminsService.findAll() };
  }

  /** POST /api/admins - create an admin account. */
  @Post()
  async create(
    @Body() dto: CreateAdminDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const user = await this.adminsService.create(dto, actor);
    return { message: 'Admin created successfully', user };
  }

  /** PATCH /api/admins/:id - update an admin's profile details. */
  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAdminDto,
  ) {
    const user = await this.adminsService.update(id, dto);
    return { message: 'Admin updated successfully', user };
  }
}
