import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { HR_STAFF } from '../../common/hr-access.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import { DepartmentsService } from './departments.service.js';
import {
  CreateDepartmentDto,
  UpdateDepartmentDto,
} from './dto/department.dto.js';

/**
 * HR09. Reading is open to Admin and the HR roles (they need it for the
 * department dropdowns); creating, changing and deleting is Admin only.
 */
@Controller('api/departments')
@UseGuards(SessionAuthGuard, RolesGuard)
export class DepartmentsController {
  constructor(private readonly departmentsService: DepartmentsService) {}

  @Get()
  @Roles(...HR_STAFF)
  async findAll() {
    return { departments: await this.departmentsService.findAll() };
  }

  @Get(':id')
  @Roles(...HR_STAFF)
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return { department: await this.departmentsService.findOne(id) };
  }

  @Post()
  @Roles(RoleName.ADMIN)
  async create(@Body() dto: CreateDepartmentDto) {
    const department = await this.departmentsService.create(dto);
    return { message: 'Department created successfully', department };
  }

  @Patch(':id')
  @Roles(RoleName.ADMIN)
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDepartmentDto,
  ) {
    const department = await this.departmentsService.update(id, dto);
    return { message: 'Department updated successfully', department };
  }

  @Delete(':id')
  @Roles(RoleName.ADMIN)
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.departmentsService.remove(id);
    return { message: 'Department deleted successfully' };
  }
}
