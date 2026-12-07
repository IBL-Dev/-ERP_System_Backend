import { SetMetadata } from '@nestjs/common';
import type { RoleName } from '../../modules/roles/enums/role-name.enum.js';

export const ROLES_KEY = 'roles';

/**
 * Lists the roles allowed to call a route. Use together with the guards:
 *   @UseGuards(SessionAuthGuard, RolesGuard)
 *   @Roles(RoleName.ADMIN, RoleName.HR_MANAGER)
 * super_admin is always allowed (see RolesGuard).
 */
export const Roles = (...roles: RoleName[]) => SetMetadata(ROLES_KEY, roles);
