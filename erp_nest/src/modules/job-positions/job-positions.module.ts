import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Department } from '../departments/entities/department.entity.js';
import { UserProfile } from '../users/entities/user-profile.entity.js';
import { JobPosition } from './entities/job-position.entity.js';
import { JobPositionsController } from './job-positions.controller.js';
import { JobPositionsService } from './job-positions.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([JobPosition, Department, UserProfile])],
  controllers: [JobPositionsController],
  providers: [JobPositionsService],
  exports: [TypeOrmModule],
})
export class JobPositionsModule {}
