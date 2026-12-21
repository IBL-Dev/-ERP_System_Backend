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
import {
  CreateJobPositionDto,
  UpdateJobPositionDto,
} from './dto/job-position.dto.js';
import { JobPositionsService } from './job-positions.service.js';

/** Same rule as departments: HR staff read, Admin changes. */
@Controller('api/job-positions')
@UseGuards(SessionAuthGuard, RolesGuard)
export class JobPositionsController {
  constructor(private readonly service: JobPositionsService) {}

  @Get()
  @Roles(...HR_STAFF)
  async findAll() {
    return { jobPositions: await this.service.findAll() };
  }

  @Get(':id')
  @Roles(...HR_STAFF)
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return { jobPosition: await this.service.findOne(id) };
  }

  @Post()
  @Roles(RoleName.ADMIN)
  async create(@Body() dto: CreateJobPositionDto) {
    const jobPosition = await this.service.create(dto);
    return { message: 'Job position created successfully', jobPosition };
  }

  @Patch(':id')
  @Roles(RoleName.ADMIN)
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateJobPositionDto,
  ) {
    const jobPosition = await this.service.update(id, dto);
    return { message: 'Job position updated successfully', jobPosition };
  }

  @Delete(':id')
  @Roles(RoleName.ADMIN)
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.service.remove(id);
    return { message: 'Job position deleted successfully' };
  }
}
