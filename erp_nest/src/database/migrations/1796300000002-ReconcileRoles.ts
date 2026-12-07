import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The ERP uses exactly these four roles (exact spelling, including the
 * capital "H").
 */
const REQUIRED_ROLES = ['super_admin', 'admin', 'Hr_manager', 'Hr_executive'];

interface RoleRow {
  id: number;
  name: string;
}

/**
 * Brings an EXISTING database (where the old seed already created
 * super_admin, admin, sales_member and hr_member) in line with the four ERP
 * roles. On a fresh database the updated seed migration already created the
 * right roles, so this migration changes nothing.
 *
 * - Missing roles are inserted; wrong spelling/case is corrected in place
 *   (the role id stays the same, so users keep their role).
 * - Roles that are not in the list are deleted, but ONLY if no user has them.
 *   If a user still has one, the migration stops with a clear message and
 *   changes nothing, so no user ever loses or silently changes a role.
 */
export class ReconcileRoles1796300000002 implements MigrationInterface {
  name = 'ReconcileRoles1796300000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const existing: RoleRow[] = await queryRunner.query(
      'SELECT `id`, `name` FROM `roles`',
    );
    const sameName = (a: string, b: string) =>
      a.toLowerCase() === b.toLowerCase();

    // 1. Check obsolete roles first, before changing anything.
    const obsolete = existing.filter(
      (role) => !REQUIRED_ROLES.some((name) => sameName(name, role.name)),
    );
    const inUse: string[] = [];
    for (const role of obsolete) {
      const [{ total }] = await queryRunner.query(
        'SELECT COUNT(*) AS `total` FROM `users` WHERE `role_id` = ?',
        [role.id],
      );
      if (Number(total) > 0) {
        inUse.push(`${role.name} (${total} user(s))`);
      }
    }
    if (inUse.length > 0) {
      throw new Error(
        `Cannot remove obsolete role(s): ${inUse.join(', ')}. ` +
          `Move those users to one of ${REQUIRED_ROLES.join(', ')} ` +
          '(UPDATE users SET role_id = ... ) and run the migration again.',
      );
    }

    // 2. Insert missing roles / fix spelling of existing ones.
    for (const name of REQUIRED_ROLES) {
      const match = existing.find((role) => sameName(role.name, name));
      if (!match) {
        await queryRunner.query('INSERT INTO `roles` (`name`) VALUES (?)', [
          name,
        ]);
      } else if (match.name !== name) {
        await queryRunner.query(
          'UPDATE `roles` SET `name` = ? WHERE `id` = ?',
          [name, match.id],
        );
      }
    }

    // 3. Remove roles that are not part of the ERP (none are in use).
    for (const role of obsolete) {
      await queryRunner.query('DELETE FROM `roles` WHERE `id` = ?', [role.id]);
    }
  }

  public async down(): Promise<void> {
    // Intentionally empty: the old role names are not used any more and
    // recreating them would only bring back roles the ERP does not support.
  }
}
