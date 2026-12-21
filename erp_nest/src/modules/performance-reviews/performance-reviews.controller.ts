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
import { HR_MANAGEMENT } from '../../common/hr-access.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  AdvanceReviewDto,
  CreateReviewCommentDto,
  CreateReviewDto,
  ReviewQueryDto,
  UpdateReviewDto,
} from './dto/performance-review.dto.js';
import { PerformanceReviewsService } from './performance-reviews.service.js';

/** HR06. Admin and Hr_manager only (Super Admin always); Hr_executive gets 403. */
@Controller('api/performance-reviews')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(...HR_MANAGEMENT)
export class PerformanceReviewsController {
  constructor(private readonly reviewsService: PerformanceReviewsService) {}

  @Get()
  async findAll(@Query() query: ReviewQueryDto) {
    return { reviews: await this.reviewsService.findAll(query) };
  }

  @Get('employee/:employeeId')
  async findByEmployee(@Param('employeeId', ParseIntPipe) employeeId: number) {
    return { reviews: await this.reviewsService.findAll({ employeeId }) };
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return { review: await this.reviewsService.findOne(id) };
  }

  @Post()
  async create(
    @Body() dto: CreateReviewDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const review = await this.reviewsService.create(dto, actor);
    return { message: 'Performance review created successfully', review };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateReviewDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const review = await this.reviewsService.update(id, dto, actor);
    return { message: 'Performance review updated successfully', review };
  }

  @Post(':id/advance')
  async advance(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AdvanceReviewDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const review = await this.reviewsService.advance(id, dto, actor);
    return { message: 'Performance review advanced successfully', review };
  }

  @Post(':id/comments')
  async addComment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateReviewCommentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const review = await this.reviewsService.addComment(id, dto, actor);
    return { message: 'Comment added successfully', review };
  }
}
