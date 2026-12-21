import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from '../users/users.module.js';
import { TrainingEnrollment } from './entities/training-enrollment.entity.js';
import { Training } from './entities/training.entity.js';
import { TrainingController, TrainingRecordsController } from './training.controller.js';
import { TrainingService } from './training.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Training, TrainingEnrollment]),
    UsersModule,
  ],
  controllers: [TrainingController, TrainingRecordsController],
  providers: [TrainingService],
})
export class TrainingModule {}
