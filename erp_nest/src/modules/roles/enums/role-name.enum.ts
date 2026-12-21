/**
 * The only four roles used by the ERP. The values must match roles.name in
 * the database exactly (including the capital "H" in the HR roles).
 */
export enum RoleName {
  SUPER_ADMIN = 'super_admin',
  ADMIN = 'admin',
  HR_MANAGER = 'Hr_manager',
  HR_EXECUTIVE = 'Hr_executive',
}
