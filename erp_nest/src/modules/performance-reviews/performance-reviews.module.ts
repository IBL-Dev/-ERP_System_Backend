import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from '../users/users.module.js';
import { PerformanceReview } from './entities/performance-review.entity.js';
import { PerformanceReviewsController } from './performance-reviews.controller.js';
import { PerformanceReviewsService } from './performance-reviews.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([PerformanceReview]), UsersModule],
  controllers: [PerformanceReviewsController],
  providers: [PerformanceReviewsService],
})
export class PerformanceReviewsModule {}
