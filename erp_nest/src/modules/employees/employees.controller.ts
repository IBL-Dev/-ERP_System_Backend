import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { HR_STAFF, PAYROLL_READERS } from '../../common/hr-access.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  CreateEmployeeDto,
  CreateSalaryChangeDto,
  EmployeeQueryDto,
  UpdateEmployeeDto,
} from './dto/employee.dto.js';
import { EmployeesService } from './employees.service.js';

/** HR01. Admin, Hr_manager and Hr_executive (Super Admin always). */
@Controller('api/employees')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(...HR_STAFF)
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  /** Also feeds the employee and Reporting Person dropdowns. */
  @Get()
  async findAll(
    @Query() query: EmployeeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { employees: await this.employeesService.findAll(query, actor) };
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return { employee: await this.employeesService.findOne(id, actor) };
  }

  @Post()
  async create(
    @Body() dto: CreateEmployeeDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const employee = await this.employeesService.create(dto, actor);
    return { message: 'Employee created successfully', employee };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const employee = await this.employeesService.update(id, dto, actor);
    return { message: 'Employee updated successfully', employee };
  }

  /** Salary figures: Hr_manager, Hr_executive and Super Admin only. */
  @Post(':id/salary-changes')
  @Roles(...PAYROLL_READERS)
  async addSalaryChange(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateSalaryChangeDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const employee = await this.employeesService.addSalaryChange(
      id,
      dto,
      actor,
    );
    return { message: 'Salary change recorded successfully', employee };
  }
}
