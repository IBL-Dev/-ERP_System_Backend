import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { RoleName } from '../../modules/roles/enums/role-name.enum.js';
import { User } from '../../modules/users/entities/user.entity.js';
import type { AuthenticatedRequest } from '../types/auth.types.js';

/**
 * Lets a request through only when it carries a valid session of an
 * existing, active user. The user and role are re-read from the database on
 * every request, so deactivating an account or changing its role takes
 * effect immediately, even for sessions that are already open.
 *
 * It only needs the global DataSource, so it can be used in any module
 * without importing anything.
 */
@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(private readonly dataSource: DataSource) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = request.session?.userId;

    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    const user = await this.dataSource.getRepository(User).findOne({
      where: { id: userId },
      relations: { role: true },
    });

    if (!user?.isActive) {
      // The account was deleted or disabled after login: end the session.
      await new Promise<void>((resolve) =>
        request.session.destroy(() => resolve()),
      );
      throw new UnauthorizedException('Authentication required');
    }

    request.user = {
      id: user.id,
      email: user.email,
      role: user.role.name as RoleName,
    };
    return true;
  }
}
