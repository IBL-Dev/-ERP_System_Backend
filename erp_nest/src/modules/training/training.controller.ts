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
  CreateTrainingDto,
  CreateTrainingRecordDto,
  TrainingRecordQueryDto,
  UpdateTrainingRecordDto,
  EnrollEmployeeDto,
  UpdateEnrollmentDto,
  UpdateTrainingDto,
} from './dto/training.dto.js';
import { TrainingService } from './training.service.js';

/** HR07. Admin, Hr_manager and Hr_executive (Super Admin always). */
@Controller('api/trainings')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(...HR_STAFF)
export class TrainingController {
  constructor(private readonly trainingService: TrainingService) {}

  @Get()
  async findAll() {
    return { trainings: await this.trainingService.findAll() };
  }

  @Get('employee/:employeeId')
  async findByEmployee(@Param('employeeId', ParseIntPipe) employeeId: number) {
    return { trainings: await this.trainingService.findByEmployee(employeeId) };
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return { training: await this.trainingService.findOne(id) };
  }

  @Post()
  async create(
    @Body() dto: CreateTrainingDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const training = await this.trainingService.create(dto, actor);
    return { message: 'Training created successfully', training };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTrainingDto,
  ) {
    const training = await this.trainingService.update(id, dto);
    return { message: 'Training updated successfully', training };
  }

  /** Adds an employee to a training. */
  @Post(':id/enrollments')
  async enroll(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: EnrollEmployeeDto,
  ) {
    const training = await this.trainingService.enroll(id, dto);
    return { message: 'Employee enrolled successfully', training };
  }

  @Patch(':id/enrollments/:enrollmentId')
  async updateEnrollment(
    @Param('id', ParseIntPipe) id: number,
    @Param('enrollmentId', ParseIntPipe) enrollmentId: number,
    @Body() dto: UpdateEnrollmentDto,
  ) {
    const training = await this.trainingService.updateEnrollment(
      id,
      enrollmentId,
      dto,
    );
    return { message: 'Enrollment updated successfully', training };
  }
}

/**
 * The Training screen shows one row per employee. These routes give it that
 * shape on top of trainings + enrollments. Same access as /api/trainings.
 */
@Controller('api/training-records')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(...HR_STAFF)
export class TrainingRecordsController {
  constructor(private readonly trainingService: TrainingService) {}

  @Get()
  async findAll(@Query() query: TrainingRecordQueryDto) {
    return { records: await this.trainingService.findRecords(query) };
  }

  @Post()
  async create(
    @Body() dto: CreateTrainingRecordDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const record = await this.trainingService.createRecord(dto, actor);
    return { message: 'Training recorded successfully', record };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTrainingRecordDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const record = await this.trainingService.updateRecord(id, dto, actor);
    return { message: 'Training updated successfully', record };
  }
}
