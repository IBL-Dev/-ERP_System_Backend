import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PayrollRecord } from './entities/payroll-record.entity.js';
import { PayrollController } from './payroll.controller.js';
import { PayrollService } from './payroll.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([PayrollRecord])],
  controllers: [PayrollController],
  providers: [PayrollService],
})
export class PayrollModule {}
