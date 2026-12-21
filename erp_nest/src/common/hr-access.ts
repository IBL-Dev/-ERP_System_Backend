import { RoleName } from '../modules/roles/enums/role-name.enum.js';

/**
 * Role groups for @Roles(). super_admin is always allowed by RolesGuard, so it
 * is not listed. Hr_manager inherits every Hr_executive permission simply by
 * being listed wherever Hr_executive is.
 */

/** Admin + both HR roles: employees, attendance, overtime, leave, training. */
export const HR_STAFF: RoleName[] = [
  RoleName.ADMIN,
  RoleName.HR_MANAGER,
  RoleName.HR_EXECUTIVE,
];

/** Admin + Hr_manager: goals and performance reviews. */
export const HR_MANAGEMENT: RoleName[] = [RoleName.ADMIN, RoleName.HR_MANAGER];

/** Read-only payroll for the two HR roles (admin has no payroll access). */
export const PAYROLL_READERS: RoleName[] = [
  RoleName.HR_MANAGER,
  RoleName.HR_EXECUTIVE,
];

/** Salary figures are visible to Super Admin and the two HR roles, not to Admin. */
export const canSeeSalary = (role: RoleName): boolean =>
  role === RoleName.SUPER_ADMIN || PAYROLL_READERS.includes(role);
