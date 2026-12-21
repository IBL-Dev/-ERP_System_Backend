import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from '../users/users.module.js';
import { OvertimeRecord } from './entities/overtime-record.entity.js';
import { OvertimeController } from './overtime.controller.js';
import { OvertimeService } from './overtime.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([OvertimeRecord]), UsersModule],
  controllers: [OvertimeController],
  providers: [OvertimeService],
})
export class OvertimeModule {}
