import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 6: the columns and tables the existing HR screens need and the
 * Phase 5 schema did not have. Everything is additive: no column or table
 * from earlier migrations is dropped, and old rows stay valid (new columns
 * are NULL or have a default).
 *
 *  - departments: code, manager_id
 *  - job_positions (new), user_profiles: position_id, address, date_of_birth, contract_*
 *  - salary_history (new)
 *  - work_shifts: grace_minutes
 *  - attendance_records: shift_id, overtime_minutes
 *  - overtime_records: rate, status, approved_by, decided_at
 *  - goals: progress; goal_tasks, goal_comments (new)
 *  - performance_reviews: cycle, stage, score, review_date, approved_by;
 *    rating / period_* become optional; review_comments (new)
 *  - training_enrollments.status: adds SCHEDULED and IN_PROGRESS
 *  - payroll_runs (new)
 */
export class ExtendHrForFrontend1796300000005 implements MigrationInterface {
  name = 'ExtendHrForFrontend1796300000005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const run = (sql: string) => queryRunner.query(sql);
    const table = (sql: string) =>
      run(`${sql} ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await run(`
      ALTER TABLE \`departments\`
        ADD COLUMN \`code\` VARCHAR(20) NULL,
        ADD COLUMN \`manager_id\` INT NULL,
        ADD UNIQUE INDEX \`UQ_departments_code\` (\`code\`),
        ADD INDEX \`IDX_departments_manager_id\` (\`manager_id\`),
        ADD CONSTRAINT \`FK_departments_manager_id\` FOREIGN KEY (\`manager_id\`)
          REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
    `);

    await table(`
      CREATE TABLE \`job_positions\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`name\` VARCHAR(100) NOT NULL,
        \`department_id\` INT NOT NULL,
        \`description\` VARCHAR(255) NULL,
        \`pay_grade\` ENUM('manager', 'executive', 'staff') NOT NULL DEFAULT 'staff',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_job_positions_department_name\` (\`department_id\`, \`name\`),
        CONSTRAINT \`FK_job_positions_department_id\` FOREIGN KEY (\`department_id\`)
          REFERENCES \`departments\` (\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await run(`
      ALTER TABLE \`user_profiles\`
        ADD COLUMN \`position_id\` INT NULL,
        ADD COLUMN \`address\` VARCHAR(255) NULL,
        ADD COLUMN \`date_of_birth\` DATE NULL,
        ADD COLUMN \`contract_type\` ENUM('permanent', 'fixed-term', 'probation') NULL,
        ADD COLUMN \`contract_start\` DATE NULL,
        ADD COLUMN \`contract_end\` DATE NULL,
        ADD INDEX \`IDX_user_profiles_position_id\` (\`position_id\`),
        ADD CONSTRAINT \`FK_user_profiles_position_id\` FOREIGN KEY (\`position_id\`)
          REFERENCES \`job_positions\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
    `);

    await table(`
      CREATE TABLE \`salary_history\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`user_id\` INT NOT NULL,
        \`effective_date\` DATE NOT NULL,
        \`amount\` DECIMAL(12,2) NOT NULL,
        \`reason\` VARCHAR(255) NOT NULL,
        \`recorded_by\` INT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_salary_history_user_id\` (\`user_id\`, \`effective_date\`),
        CONSTRAINT \`FK_salary_history_user_id\` FOREIGN KEY (\`user_id\`)
          REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT \`FK_salary_history_recorded_by\` FOREIGN KEY (\`recorded_by\`)
          REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);

    await run(`
      ALTER TABLE \`work_shifts\`
        ADD COLUMN \`grace_minutes\` SMALLINT UNSIGNED NOT NULL DEFAULT 0
    `);

    await run(`
      ALTER TABLE \`attendance_records\`
        ADD COLUMN \`shift_id\` INT NULL,
        ADD COLUMN \`overtime_minutes\` INT UNSIGNED NULL,
        ADD CONSTRAINT \`FK_attendance_shift_id\` FOREIGN KEY (\`shift_id\`)
          REFERENCES \`work_shifts\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
    `);

    await run(`
      ALTER TABLE \`overtime_records\`
        ADD COLUMN \`rate\` DECIMAL(10,2) NULL,
        ADD COLUMN \`status\` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
        ADD COLUMN \`approved_by\` INT NULL,
        ADD COLUMN \`decided_at\` TIMESTAMP NULL DEFAULT NULL,
        ADD CONSTRAINT \`FK_overtime_approved_by\` FOREIGN KEY (\`approved_by\`)
          REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
    `);

    await run(`
      ALTER TABLE \`goals\`
        ADD COLUMN \`progress\` TINYINT UNSIGNED NOT NULL DEFAULT 0
    `);

    await table(`
      CREATE TABLE \`goal_tasks\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`goal_id\` INT NOT NULL,
        \`text\` VARCHAR(255) NOT NULL,
        \`done\` TINYINT(1) NOT NULL DEFAULT 0,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_goal_tasks_goal_id\` (\`goal_id\`),
        CONSTRAINT \`FK_goal_tasks_goal_id\` FOREIGN KEY (\`goal_id\`)
          REFERENCES \`goals\` (\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await table(`
      CREATE TABLE \`goal_comments\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`goal_id\` INT NOT NULL,
        \`author_id\` INT NULL,
        \`text\` VARCHAR(1000) NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_goal_comments_goal_id\` (\`goal_id\`),
        CONSTRAINT \`FK_goal_comments_goal_id\` FOREIGN KEY (\`goal_id\`)
          REFERENCES \`goals\` (\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT \`FK_goal_comments_author_id\` FOREIGN KEY (\`author_id\`)
          REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);

    // The Phase 5 rating (1-5) and period dates stay for old rows but are no
    // longer required; the screens use cycle + score (0-100) + stage.
    await run(`
      ALTER TABLE \`performance_reviews\`
        MODIFY COLUMN \`period_start\` DATE NULL,
        MODIFY COLUMN \`period_end\` DATE NULL,
        MODIFY COLUMN \`rating\` TINYINT UNSIGNED NULL,
        ADD COLUMN \`cycle\` VARCHAR(50) NULL,
        ADD COLUMN \`stage\` ENUM('self-review', 'manager-review', 'completed') NOT NULL DEFAULT 'completed',
        ADD COLUMN \`score\` TINYINT UNSIGNED NULL,
        ADD COLUMN \`review_date\` DATE NULL,
        ADD COLUMN \`approved_by\` INT NULL,
        ADD CONSTRAINT \`FK_reviews_approved_by\` FOREIGN KEY (\`approved_by\`)
          REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
    `);

    await table(`
      CREATE TABLE \`review_comments\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`review_id\` INT NOT NULL,
        \`author_id\` INT NULL,
        \`text\` VARCHAR(1000) NOT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_review_comments_review_id\` (\`review_id\`),
        CONSTRAINT \`FK_review_comments_review_id\` FOREIGN KEY (\`review_id\`)
          REFERENCES \`performance_reviews\` (\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT \`FK_review_comments_author_id\` FOREIGN KEY (\`author_id\`)
          REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);

    await run(`
      ALTER TABLE \`training_enrollments\`
        MODIFY COLUMN \`status\`
          ENUM('ENROLLED', 'COMPLETED', 'CANCELLED', 'SCHEDULED', 'IN_PROGRESS')
          NOT NULL DEFAULT 'ENROLLED'
    `);

    await table(`
      CREATE TABLE \`payroll_runs\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`period_start\` DATE NOT NULL,
        \`period_end\` DATE NOT NULL,
        \`status\` ENUM('DRAFT', 'FINALIZED', 'PAID') NOT NULL DEFAULT 'DRAFT',
        \`total_payout\` DECIMAL(14,2) NULL,
        \`created_by\` INT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_payroll_runs_period\` (\`period_start\`, \`period_end\`),
        CONSTRAINT \`FK_payroll_runs_created_by\` FOREIGN KEY (\`created_by\`)
          REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const run = (sql: string) => queryRunner.query(sql);
    await run('DROP TABLE `payroll_runs`');
    await run(`UPDATE \`training_enrollments\` SET \`status\` = 'ENROLLED' WHERE \`status\` IN ('SCHEDULED', 'IN_PROGRESS')`);
    await run(`ALTER TABLE \`training_enrollments\` MODIFY COLUMN \`status\` ENUM('ENROLLED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'ENROLLED'`);
    await run('DROP TABLE `review_comments`');
    await run(`
      ALTER TABLE \`performance_reviews\`
        DROP FOREIGN KEY \`FK_reviews_approved_by\`,
        DROP COLUMN \`approved_by\`, DROP COLUMN \`review_date\`, DROP COLUMN \`score\`,
        DROP COLUMN \`stage\`, DROP COLUMN \`cycle\`
    `);
    await run('DROP TABLE `goal_comments`');
    await run('DROP TABLE `goal_tasks`');
    await run('ALTER TABLE `goals` DROP COLUMN `progress`');
    await run(`
      ALTER TABLE \`overtime_records\`
        DROP FOREIGN KEY \`FK_overtime_approved_by\`,
        DROP COLUMN \`decided_at\`, DROP COLUMN \`approved_by\`,
        DROP COLUMN \`status\`, DROP COLUMN \`rate\`
    `);
    await run(`
      ALTER TABLE \`attendance_records\`
        DROP FOREIGN KEY \`FK_attendance_shift_id\`,
        DROP COLUMN \`overtime_minutes\`, DROP COLUMN \`shift_id\`
    `);
    await run('ALTER TABLE `work_shifts` DROP COLUMN `grace_minutes`');
    await run('DROP TABLE `salary_history`');
    await run(`
      ALTER TABLE \`user_profiles\`
        DROP FOREIGN KEY \`FK_user_profiles_position_id\`,
        DROP INDEX \`IDX_user_profiles_position_id\`,
        DROP COLUMN \`contract_end\`, DROP COLUMN \`contract_start\`, DROP COLUMN \`contract_type\`,
        DROP COLUMN \`date_of_birth\`, DROP COLUMN \`address\`, DROP COLUMN \`position_id\`
    `);
    await run('DROP TABLE `job_positions`');
    await run(`
      ALTER TABLE \`departments\`
        DROP FOREIGN KEY \`FK_departments_manager_id\`,
        DROP INDEX \`IDX_departments_manager_id\`,
        DROP INDEX \`UQ_departments_code\`,
        DROP COLUMN \`manager_id\`, DROP COLUMN \`code\`
    `);
  }
}
