import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DepartmentsModule } from '../departments/departments.module.js';
import { RolesModule } from '../roles/roles.module.js';
import { UsersModule } from '../users/users.module.js';
import { AdminsController } from './admins.controller.js';
import { AdminsService } from './admins.service.js';

/**
 * Super Admin only: create admin accounts and update admin profiles.
 * Reuses AuthService (registration) and the existing entities.
 */
@Module({
  imports: [AuthModule, UsersModule, RolesModule, DepartmentsModule],
  controllers: [AdminsController],
  providers: [AdminsService],
})
export class AdminsModule {}
