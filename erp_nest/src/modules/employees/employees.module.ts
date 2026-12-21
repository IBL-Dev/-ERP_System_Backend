import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SalaryChange } from './entities/salary-change.entity.js';
import { JobPositionsModule } from '../job-positions/job-positions.module.js';
import { DepartmentsModule } from '../departments/departments.module.js';
import { RolesModule } from '../roles/roles.module.js';
import { UsersModule } from '../users/users.module.js';
import { WorkShiftsModule } from '../work-shifts/work-shifts.module.js';
import { EmployeesController } from './employees.controller.js';
import { EmployeesService } from './employees.service.js';

@Module({
  imports: [
    UsersModule,
    RolesModule,
    DepartmentsModule,
    WorkShiftsModule,
    JobPositionsModule,
    TypeOrmModule.forFeature([SalaryChange]),
  ],
  controllers: [EmployeesController],
  providers: [EmployeesService],
})
export class EmployeesModule {}
