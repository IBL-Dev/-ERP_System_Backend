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
import { RoleName } from '../roles/enums/role-name.enum.js';
import { AttendanceService } from './attendance.service.js';
import {
  AttendanceQueryDto,
  CreateAttendanceDto,
  UpdateAttendanceDto,
} from './dto/attendance.dto.js';

/**
 * HR03. Admin adds records; Admin, Hr_manager and Hr_executive view and
 * update them (Super Admin always).
 */
@Controller('api/attendance')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(...HR_STAFF)
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get()
  async findAll(@Query() query: AttendanceQueryDto) {
    return { attendance: await this.attendanceService.findAll(query) };
  }

  @Get('employee/:employeeId')
  async findByEmployee(
    @Param('employeeId', ParseIntPipe) employeeId: number,
    @Query() query: AttendanceQueryDto,
  ) {
    return {
      attendance: await this.attendanceService.findAll({ ...query, employeeId }),
    };
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return { attendance: await this.attendanceService.findOne(id) };
  }

  @Post()
  @Roles(RoleName.ADMIN)
  async create(
    @Body() dto: CreateAttendanceDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const attendance = await this.attendanceService.create(dto, actor);
    return { message: 'Attendance added successfully', attendance };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAttendanceDto,
  ) {
    const attendance = await this.attendanceService.update(id, dto);
    return { message: 'Attendance updated successfully', attendance };
  }
}
