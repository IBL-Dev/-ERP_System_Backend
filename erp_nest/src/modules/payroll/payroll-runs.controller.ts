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
import { PAYROLL_READERS } from '../../common/hr-access.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import {
  CreatePayrollRunDto,
  UpdatePayrollRunStatusDto,
} from './dto/payroll-run.dto.js';
import { PayrollRunsService } from './payroll-runs.service.js';

/**
 * Payroll runs. Hr_manager and Hr_executive can read (Super Admin always);
 * only Super Admin can create a run or move it forward, the same as the
 * Payroll screen. Admin has no payroll access.
 */
@Controller('api/payroll-runs')
@UseGuards(SessionAuthGuard, RolesGuard)
export class PayrollRunsController {
  constructor(private readonly service: PayrollRunsService) {}

  @Get()
  @Roles(...PAYROLL_READERS)
  async findAll() {
    return { payrollRuns: await this.service.findAll() };
  }

  @Post()
  @Roles(RoleName.SUPER_ADMIN)
  async create(
    @Body() dto: CreatePayrollRunDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const payrollRun = await this.service.create(dto, actor);
    return { message: 'Payroll run created successfully', payrollRun };
  }

  @Patch(':id/status')
  @Roles(RoleName.SUPER_ADMIN)
  async updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePayrollRunStatusDto,
  ) {
    const payrollRun = await this.service.updateStatus(id, dto);
    return { message: 'Payroll run updated successfully', payrollRun };
  }
}
