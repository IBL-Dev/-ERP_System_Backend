import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from '../users/users.module.js';
import { LeaveRequest } from './entities/leave-request.entity.js';
import { LeaveController } from './leave.controller.js';
import { LeaveService } from './leave.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([LeaveRequest]), UsersModule],
  controllers: [LeaveController],
  providers: [LeaveService],
})
export class LeaveModule {}
