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
import { HR_STAFF } from '../../common/hr-access.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  CreateOvertimeDto,
  OvertimeQueryDto,
  UpdateOvertimeDto,
} from './dto/overtime.dto.js';
import { OvertimeStatus } from './entities/overtime-record.entity.js';
import { OvertimeService } from './overtime.service.js';

/** HR12. Admin, Hr_manager and Hr_executive: view, add, update (Super Admin always). */
@Controller('api/overtime')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(...HR_STAFF)
export class OvertimeController {
  constructor(private readonly overtimeService: OvertimeService) {}

  @Get()
  async findAll(@Query() query: OvertimeQueryDto) {
    return { overtime: await this.overtimeService.findAll(query) };
  }

  @Get('employee/:employeeId')
  async findByEmployee(
    @Param('employeeId', ParseIntPipe) employeeId: number,
    @Query() query: OvertimeQueryDto,
  ) {
    return {
      overtime: await this.overtimeService.findAll({ ...query, employeeId }),
    };
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return { overtime: await this.overtimeService.findOne(id) };
  }

  @Post()
  async create(
    @Body() dto: CreateOvertimeDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const overtime = await this.overtimeService.create(dto, actor);
    return { message: 'Overtime recorded successfully', overtime };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOvertimeDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const overtime = await this.overtimeService.update(id, dto, actor);
    return { message: 'Overtime updated successfully', overtime };
  }

  @Post(':id/approve')
  async approve(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const overtime = await this.overtimeService.decide(
      id,
      OvertimeStatus.APPROVED,
      actor,
    );
    return { message: 'Overtime approved successfully', overtime };
  }

  @Post(':id/reject')
  async reject(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const overtime = await this.overtimeService.decide(
      id,
      OvertimeStatus.REJECTED,
      actor,
    );
    return { message: 'Overtime rejected successfully', overtime };
  }
}
