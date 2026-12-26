import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { configurations, validateEnv } from './config/index.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { AdminsModule } from './modules/admins/admins.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { DepartmentsModule } from './modules/departments/departments.module.js';
import { AttendanceModule } from './modules/attendance/attendance.module.js';
import { EmployeesModule } from './modules/employees/employees.module.js';
import { GoalsModule } from './modules/goals/goals.module.js';
import { JobPositionsModule } from './modules/job-positions/job-positions.module.js';
import { LeaveModule } from './modules/leave/leave.module.js';
import { OvertimeModule } from './modules/overtime/overtime.module.js';
import { PayrollModule } from './modules/payroll/payroll.module.js';
import { PerformanceReviewsModule } from './modules/performance-reviews/performance-reviews.module.js';
import { TrainingModule } from './modules/training/training.module.js';
import { WorkShiftsModule } from './modules/work-shifts/work-shifts.module.js';
import { RolesModule } from './modules/roles/roles.module.js';
import { InventoryModule } from './modules/inventory/inventory.module.js';
import { SupplierModule } from './modules/supplier/supplier.module.js';
import { SalesModule } from './modules/sales/sales.module.js';
import { UsersModule } from './modules/users/users.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Keep ConfigModule first: it loads .env into process.env, so everything
    // below (including ObserveModule) can read those variables.
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: configurations,
      validate: validateEnv,
    }),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'erp_nest',
    }),
    
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 20 }],
      errorMessage: 'Too many requests. Please try again later.',
    }),
    DatabaseModule,
    HealthModule,
    // Phase 1: Users & Roles
    RolesModule,
    DepartmentsModule,
    JobPositionsModule,
    UsersModule,
    // Phase 2: Authentication
    AuthModule,
    // Phase 3: Authorization (Super Admin: admin accounts, new roles)
    AdminsModule,
    // Phase 5: HR (departments are registered above)
    WorkShiftsModule,
    EmployeesModule,
    AttendanceModule,
    OvertimeModule,
    LeaveModule,
    GoalsModule,
    PerformanceReviewsModule,
    TrainingModule,
    PayrollModule,
    InventoryModule,
    SupplierModule,
    SalesModule,
    // Further business modules (Finance, ...) will be added here later.
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Applies the rate limit to every route.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
