import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { PAYROLL_READERS } from '../../common/hr-access.js';
import { PayrollQueryDto } from './dto/payroll.dto.js';
import { PayrollService } from './payroll.service.js';

/**
 * Payroll, read only. Hr_manager and Hr_executive can read (Super Admin
 * always); Admin has no payroll access. There are deliberately no POST,
 * PATCH or DELETE routes.
 */
@Controller('api/payroll')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(...PAYROLL_READERS)
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) {}

  @Get()
  async findAll(@Query() query: PayrollQueryDto) {
    return { payroll: await this.payrollService.findAll(query) };
  }

  @Get('employee/:employeeId')
  async findByEmployee(
    @Param('employeeId', ParseIntPipe) employeeId: number,
    @Query() query: PayrollQueryDto,
  ) {
    return {
      payroll: await this.payrollService.findAll({ ...query, employeeId }),
    };
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return { payroll: await this.payrollService.findOne(id) };
  }
}
