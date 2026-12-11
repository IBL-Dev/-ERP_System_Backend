import { Module } from '@nestjs/common';
import { DepartmentsModule } from '../departments/departments.module.js';
import { RolesModule } from '../roles/roles.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

/**
 * Login, logout, registration and "current user".
 * Reuses the entities registered by the Users, Roles and Departments modules.
 * The session middleware itself is set up in src/app.setup.ts.
 */
@Module({
  imports: [UsersModule, RolesModule, DepartmentsModule],
  controllers: [AuthController],
  providers: [AuthService],
  // Used by the Admins module (Super Admin creates admin accounts).
  exports: [AuthService],
})
export class AuthModule {}
