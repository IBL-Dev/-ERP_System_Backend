import { ForbiddenException, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RoleName } from '../../modules/roles/enums/role-name.enum.js';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import type { AuthenticatedRequest } from '../types/auth.types.js';

/**
 * Checks the @Roles() list of a route against the logged-in user's role.
 * Must run after SessionAuthGuard (it needs request.user).
 *
 * - No @Roles() on the route: any authenticated user is allowed.
 * - super_admin has full system access, so it always passes.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const allowedRoles = this.reflector.getAllAndOverride<
      RoleName[] | undefined
    >(ROLES_KEY, [context.getHandler(), context.getClass()]);

    if (!allowedRoles || allowedRoles.length === 0) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();

    if (
      user?.role === RoleName.SUPER_ADMIN ||
      allowedRoles.includes(user?.role)
    ) {
      return true;
    }

    throw new ForbiddenException('You do not have permission to do this');
  }
}
