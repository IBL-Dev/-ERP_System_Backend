import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PayrollRecord } from './entities/payroll-record.entity.js';
import { PayrollRun } from './entities/payroll-run.entity.js';
import { PayrollController } from './payroll.controller.js';
import { PayrollRunsController } from './payroll-runs.controller.js';
import { PayrollRunsService } from './payroll-runs.service.js';
import { PayrollService } from './payroll.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([PayrollRecord, PayrollRun])],
  controllers: [PayrollController, PayrollRunsController],
  providers: [PayrollService, PayrollRunsService],
})
export class PayrollModule {}
