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
import { Roles } from '../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { HR_STAFF } from '../../common/hr-access.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import {
  CreateWorkShiftDto,
  UpdateWorkShiftDto,
} from './dto/work-shift.dto.js';
import { WorkShiftsService } from './work-shifts.service.js';

/**
 * HR11. Admin creates and changes shifts; the HR roles may read them (for the
 * shift dropdown on the employee form). A shift is assigned to an employee
 * with PATCH /api/employees/:id { shiftId }.
 */
@Controller('api/work-shifts')
@UseGuards(SessionAuthGuard, RolesGuard)
export class WorkShiftsController {
  constructor(private readonly shiftsService: WorkShiftsService) {}

  @Get()
  @Roles(...HR_STAFF)
  async findAll() {
    return { shifts: await this.shiftsService.findAll() };
  }

  @Get(':id')
  @Roles(...HR_STAFF)
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return { shift: await this.shiftsService.findOne(id) };
  }

  @Post()
  @Roles(RoleName.ADMIN)
  async create(@Body() dto: CreateWorkShiftDto) {
    const shift = await this.shiftsService.create(dto);
    return { message: 'Work shift created successfully', shift };
  }

  @Patch(':id')
  @Roles(RoleName.ADMIN)
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateWorkShiftDto,
  ) {
    const shift = await this.shiftsService.update(id, dto);
    return { message: 'Work shift updated successfully', shift };
  }
}
