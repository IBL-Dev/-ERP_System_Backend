import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkShift } from './entities/work-shift.entity.js';
import { WorkShiftsController } from './work-shifts.controller.js';
import { WorkShiftsService } from './work-shifts.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([WorkShift])],
  controllers: [WorkShiftsController],
  providers: [WorkShiftsService],
  exports: [TypeOrmModule],
})
export class WorkShiftsModule {}
