import {
  Body,
  Controller,
  Delete,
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
import { HR_MANAGEMENT } from '../../common/hr-access.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  CreateGoalCommentDto,
  CreateGoalDto,
  CreateGoalTaskDto,
  GoalQueryDto,
  UpdateGoalDto,
  UpdateGoalProgressDto,
  UpdateGoalStatusDto,
  UpdateGoalTaskDto,
} from './dto/goal.dto.js';
import { GoalsService } from './goals.service.js';

/** HR05. Admin and Hr_manager only (Super Admin always); Hr_executive gets 403. */
@Controller('api/goals')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(...HR_MANAGEMENT)
export class GoalsController {
  constructor(private readonly goalsService: GoalsService) {}

  @Get()
  async findAll(@Query() query: GoalQueryDto) {
    return { goals: await this.goalsService.findAll(query) };
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return { goal: await this.goalsService.findOne(id) };
  }

  @Post()
  async create(
    @Body() dto: CreateGoalDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const goal = await this.goalsService.create(dto, actor);
    return { message: 'Goal created successfully', goal };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateGoalDto,
  ) {
    const goal = await this.goalsService.update(id, dto);
    return { message: 'Goal updated successfully', goal };
  }

  @Patch(':id/status')
  async updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateGoalStatusDto,
  ) {
    const goal = await this.goalsService.updateStatus(id, dto);
    return { message: 'Goal status updated successfully', goal };
  }

  @Patch(':id/progress')
  async updateProgress(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateGoalProgressDto,
  ) {
    const goal = await this.goalsService.updateProgress(id, dto);
    return { message: 'Goal progress updated successfully', goal };
  }

  @Post(':id/tasks')
  async addTask(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateGoalTaskDto,
  ) {
    const goal = await this.goalsService.addTask(id, dto);
    return { message: 'Task added successfully', goal };
  }

  @Patch(':id/tasks/:taskId')
  async updateTask(
    @Param('id', ParseIntPipe) id: number,
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() dto: UpdateGoalTaskDto,
  ) {
    const goal = await this.goalsService.updateTask(id, taskId, dto);
    return { message: 'Task updated successfully', goal };
  }

  @Delete(':id/tasks/:taskId')
  async removeTask(
    @Param('id', ParseIntPipe) id: number,
    @Param('taskId', ParseIntPipe) taskId: number,
  ) {
    const goal = await this.goalsService.removeTask(id, taskId);
    return { message: 'Task removed successfully', goal };
  }

  @Post(':id/comments')
  async addComment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateGoalCommentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const goal = await this.goalsService.addComment(id, dto, actor);
    return { message: 'Comment added successfully', goal };
  }
}
