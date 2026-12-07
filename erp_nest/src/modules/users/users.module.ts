import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserProfile } from './entities/user-profile.entity.js';
import { User } from './entities/user.entity.js';

/**
 * Phase 1 only registers the entities. Services, controllers and DTOs
 * (and authentication) are added in later phases.
 */
@Module({
  imports: [TypeOrmModule.forFeature([User, UserProfile])],
  exports: [TypeOrmModule],
})
export class UsersModule {}
