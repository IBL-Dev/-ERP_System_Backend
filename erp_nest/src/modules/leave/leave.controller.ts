import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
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
  CreateLeaveDto,
  LeaveDecisionDto,
  LeaveQueryDto,
  UpdateLeaveDto,
} from './dto/leave.dto.js';
import { LeaveService } from './leave.service.js';

/**
 * HR04. Admin, Hr_manager and Hr_executive (Super Admin always) may submit,
 * view, edit, cancel, approve and reject. The service refuses to let anyone
 * approve or reject their own request.
 */
@Controller('api/leave-requests')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(...HR_STAFF)
export class LeaveController {
  constructor(private readonly leaveService: LeaveService) {}

  @Get()
  async findAll(@Query() query: LeaveQueryDto) {
    return { leaveRequests: await this.leaveService.findAll(query) };
  }

  @Get('employee/:employeeId')
  async findByEmployee(
    @Param('employeeId', ParseIntPipe) employeeId: number,
    @Query() query: LeaveQueryDto,
  ) {
    return {
      leaveRequests: await this.leaveService.findAll({ ...query, employeeId }),
    };
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return { leaveRequest: await this.leaveService.findOne(id) };
  }

  @Post()
  async create(
    @Body() dto: CreateLeaveDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const leaveRequest = await this.leaveService.create(dto, actor);
    return { message: 'Leave request submitted successfully', leaveRequest };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateLeaveDto,
  ) {
    const leaveRequest = await this.leaveService.update(id, dto);
    return { message: 'Leave request updated successfully', leaveRequest };
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  async approve(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: LeaveDecisionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const leaveRequest = await this.leaveService.approve(id, dto, actor);
    return { message: 'Leave request approved', leaveRequest };
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  async reject(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: LeaveDecisionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const leaveRequest = await this.leaveService.reject(id, dto, actor);
    return { message: 'Leave request rejected', leaveRequest };
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancel(@Param('id', ParseIntPipe) id: number) {
    const leaveRequest = await this.leaveService.cancel(id);
    return { message: 'Leave request cancelled', leaveRequest };
  }
}
