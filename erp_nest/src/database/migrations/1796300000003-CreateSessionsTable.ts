import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Why this table exists: login sessions must be stored on the server in a
 * persistent store (not in memory), so they survive a restart and work with
 * more than one server instance. express-session talks to MySQL through
 * express-mysql-session, which expects exactly this layout. The store is
 * configured NOT to create the table itself, so the schema is owned by
 * migrations like every other table.
 *
 * `data` holds the serialized session, which contains only the user id.
 */
export class CreateSessionsTable1796300000003 implements MigrationInterface {
  name = 'CreateSessionsTable1796300000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`sessions\` (
        \`session_id\` VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
        \`expires\` INT UNSIGNED NOT NULL,
        \`data\` MEDIUMTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
        PRIMARY KEY (\`session_id\`),
        INDEX \`IDX_sessions_expires\` (\`expires\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `sessions`');
  }
}
