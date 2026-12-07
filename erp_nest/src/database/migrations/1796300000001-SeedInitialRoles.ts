import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Initial role names. Edit this list BEFORE running the migration if the
 * role set changes; after it has run, add a new migration instead.
 *
 * Phase 2 changed the role set to the four ERP roles. Databases where this
 * migration already ran with the old names are fixed by the
 * ReconcileRoles migration.
 */
const INITIAL_ROLES = ['super_admin', 'admin', 'Hr_manager', 'Hr_executive'];

/**
 * Seeds the initial roles. No users or passwords are created here.
 */
export class SeedInitialRoles1796300000001 implements MigrationInterface {
  name = 'SeedInitialRoles1796300000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const role of INITIAL_ROLES) {
      // Safe to re-run: an existing role is left untouched.
      await queryRunner.query(
        'INSERT INTO `roles` (`name`) VALUES (?) ON DUPLICATE KEY UPDATE `name` = `name`',
        [role],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Removes only the seeded roles. If a user still references one of them,
    // the foreign key blocks the delete and the revert fails instead of
    // silently losing data.
    await queryRunner.query('DELETE FROM `roles` WHERE `name` IN (?)', [
      INITIAL_ROLES,
    ]);
  }
}
