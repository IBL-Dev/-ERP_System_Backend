import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 1 schema: roles, departments, users, user_profiles.
 * Tables are created in dependency order and dropped in reverse order.
 * Constraint names match the entity definitions, so
 * `npm run typeorm -- schema:log` reports no differences.
 */
export class CreateUsersAndRolesSchema1796300000000 implements MigrationInterface {
  name = 'CreateUsersAndRolesSchema1796300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`roles\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`name\` VARCHAR(50) NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_roles_name\` (\`name\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`departments\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`name\` VARCHAR(100) NOT NULL,
        \`description\` VARCHAR(255) NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_departments_name\` (\`name\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`users\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`email\` VARCHAR(100) NOT NULL,
        \`password_hash\` VARCHAR(255) NOT NULL,
        \`role_id\` INT NOT NULL,
        \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
        \`last_login_at\` TIMESTAMP NULL DEFAULT NULL,
        \`created_by\` INT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_users_email\` (\`email\`),
        INDEX \`IDX_users_role_id\` (\`role_id\`),
        INDEX \`IDX_users_created_by\` (\`created_by\`),
        CONSTRAINT \`FK_users_role_id\` FOREIGN KEY (\`role_id\`)
          REFERENCES \`roles\` (\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT \`FK_users_created_by\` FOREIGN KEY (\`created_by\`)
          REFERENCES \`users\` (\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`user_profiles\` (
        \`user_id\` INT NOT NULL,
        \`first_name\` VARCHAR(100) NOT NULL,
        \`last_name\` VARCHAR(100) NOT NULL,
        \`phone\` VARCHAR(20) NULL,
        \`department_id\` INT NULL,
        \`hire_date\` DATE NULL,
        \`status\` ENUM('ACTIVE', 'ON_LEAVE', 'TERMINATED') NOT NULL DEFAULT 'ACTIVE',
        \`emergency_contact\` VARCHAR(100) NULL,
        PRIMARY KEY (\`user_id\`),
        INDEX \`IDX_user_profiles_department_id\` (\`department_id\`),
        CONSTRAINT \`FK_user_profiles_user_id\` FOREIGN KEY (\`user_id\`)
          REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT \`FK_user_profiles_department_id\` FOREIGN KEY (\`department_id\`)
          REFERENCES \`departments\` (\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Reverse dependency order: children first.
    await queryRunner.query('DROP TABLE `user_profiles`');
    await queryRunner.query('DROP TABLE `users`');
    await queryRunner.query('DROP TABLE `departments`');
    await queryRunner.query('DROP TABLE `roles`');
  }
}
