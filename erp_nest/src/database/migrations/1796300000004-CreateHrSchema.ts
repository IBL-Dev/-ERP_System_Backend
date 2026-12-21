import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 5 schema for the HR module.
 *
 *  - work_shifts, attendance_records, overtime_records, leave_requests,
 *    goals, performance_reviews, trainings, training_enrollments and
 *    payroll_records are new.
 *  - user_profiles gets two optional columns: reporting_manager_id (the
 *    self-referencing Reporting Person link, profile -> users) and shift_id.
 *
 * Employees are the existing users + user_profiles rows, so no employees
 * table is created. Rows that belong to an employee are removed with the
 * user (CASCADE); "who did it" columns become NULL if that user is removed.
 */
export class CreateHrSchema1796300000004 implements MigrationInterface {
  name = 'CreateHrSchema1796300000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = (sql: string) =>
      queryRunner.query(
        `${sql} ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
      );

    await table(`
      CREATE TABLE \`work_shifts\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`name\` VARCHAR(100) NOT NULL,
        \`start_time\` TIME NOT NULL,
        \`end_time\` TIME NOT NULL,
        \`description\` VARCHAR(255) NULL,
        \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_work_shifts_name\` (\`name\`)
      )
    `);

    await queryRunner.query(`
      ALTER TABLE \`user_profiles\`
        ADD COLUMN \`reporting_manager_id\` INT NULL,
        ADD COLUMN \`shift_id\` INT NULL,
        ADD INDEX \`IDX_user_profiles_reporting_manager_id\` (\`reporting_manager_id\`),
        ADD INDEX \`IDX_user_profiles_shift_id\` (\`shift_id\`),
        ADD CONSTRAINT \`FK_user_profiles_reporting_manager_id\` FOREIGN KEY (\`reporting_manager_id\`)
          REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION,
        ADD CONSTRAINT \`FK_user_profiles_shift_id\` FOREIGN KEY (\`shift_id\`)
          REFERENCES \`work_shifts\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
    `);

    await table(`
      CREATE TABLE \`attendance_records\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`user_id\` INT NOT NULL,
        \`work_date\` DATE NOT NULL,
        \`check_in\` TIME NULL,
        \`check_out\` TIME NULL,
        \`status\` ENUM('PRESENT', 'ABSENT', 'LATE', 'HALF_DAY', 'ON_LEAVE') NOT NULL DEFAULT 'PRESENT',
        \`notes\` VARCHAR(255) NULL,
        \`recorded_by\` INT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_attendance_user_date\` (\`user_id\`, \`work_date\`),
        INDEX \`IDX_attendance_work_date\` (\`work_date\`),
        CONSTRAINT \`FK_attendance_user_id\` FOREIGN KEY (\`user_id\`)
          REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT \`FK_attendance_recorded_by\` FOREIGN KEY (\`recorded_by\`)
          REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);

    await table(`
      CREATE TABLE \`overtime_records\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`user_id\` INT NOT NULL,
        \`work_date\` DATE NOT NULL,
        \`hours\` DECIMAL(4,2) NOT NULL,
        \`reason\` VARCHAR(255) NULL,
        \`recorded_by\` INT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_overtime_user_date\` (\`user_id\`, \`work_date\`),
        INDEX \`IDX_overtime_work_date\` (\`work_date\`),
        CONSTRAINT \`FK_overtime_user_id\` FOREIGN KEY (\`user_id\`)
          REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT \`FK_overtime_recorded_by\` FOREIGN KEY (\`recorded_by\`)
          REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);

    await table(`
      CREATE TABLE \`leave_requests\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`user_id\` INT NOT NULL,
        \`leave_type\` ENUM('ANNUAL', 'SICK', 'CASUAL', 'UNPAID', 'OTHER') NOT NULL,
        \`start_date\` DATE NOT NULL,
        \`end_date\` DATE NOT NULL,
        \`reason\` VARCHAR(255) NULL,
        \`status\` ENUM('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
        \`requested_by\` INT NULL,
        \`decided_by\` INT NULL,
        \`decided_at\` TIMESTAMP NULL DEFAULT NULL,
        \`decision_note\` VARCHAR(255) NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_leave_user_id\` (\`user_id\`),
        INDEX \`IDX_leave_status\` (\`status\`),
        CONSTRAINT \`FK_leave_user_id\` FOREIGN KEY (\`user_id\`)
          REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT \`FK_leave_requested_by\` FOREIGN KEY (\`requested_by\`)
          REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION,
        CONSTRAINT \`FK_leave_decided_by\` FOREIGN KEY (\`decided_by\`)
          REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);

    await table(`
      CREATE TABLE \`goals\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`user_id\` INT NOT NULL,
        \`title\` VARCHAR(150) NOT NULL,
        \`description\` TEXT NULL,
        \`target_date\` DATE NULL,
        \`status\` ENUM('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'NOT_STARTED',
        \`created_by\` INT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_goals_user_id\` (\`user_id\`),
        CONSTRAINT \`FK_goals_user_id\` FOREIGN KEY (\`user_id\`)
          REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT \`FK_goals_created_by\` FOREIGN KEY (\`created_by\`)
          REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);

    await table(`
      CREATE TABLE \`performance_reviews\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`user_id\` INT NOT NULL,
        \`reviewer_id\` INT NULL,
        \`period_start\` DATE NOT NULL,
        \`period_end\` DATE NOT NULL,
        \`rating\` TINYINT UNSIGNED NOT NULL,
        \`comments\` TEXT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_reviews_user_period\` (\`user_id\`, \`period_start\`, \`period_end\`),
        CONSTRAINT \`FK_reviews_user_id\` FOREIGN KEY (\`user_id\`)
          REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT \`FK_reviews_reviewer_id\` FOREIGN KEY (\`reviewer_id\`)
          REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);

    await table(`
      CREATE TABLE \`trainings\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`title\` VARCHAR(150) NOT NULL,
        \`description\` TEXT NULL,
        \`provider\` VARCHAR(150) NULL,
        \`start_date\` DATE NOT NULL,
        \`end_date\` DATE NOT NULL,
        \`created_by\` INT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_trainings_title_start\` (\`title\`, \`start_date\`),
        CONSTRAINT \`FK_trainings_created_by\` FOREIGN KEY (\`created_by\`)
          REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);

    await table(`
      CREATE TABLE \`training_enrollments\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`training_id\` INT NOT NULL,
        \`user_id\` INT NOT NULL,
        \`status\` ENUM('ENROLLED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'ENROLLED',
        \`completed_on\` DATE NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_enrollments_training_user\` (\`training_id\`, \`user_id\`),
        INDEX \`IDX_enrollments_user_id\` (\`user_id\`),
        CONSTRAINT \`FK_enrollments_training_id\` FOREIGN KEY (\`training_id\`)
          REFERENCES \`trainings\` (\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT \`FK_enrollments_user_id\` FOREIGN KEY (\`user_id\`)
          REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    // Read-only in this phase: nothing in the API writes to this table yet.
    await table(`
      CREATE TABLE \`payroll_records\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`user_id\` INT NOT NULL,
        \`period_start\` DATE NOT NULL,
        \`period_end\` DATE NOT NULL,
        \`basic_salary\` DECIMAL(12,2) NOT NULL,
        \`allowances\` DECIMAL(12,2) NOT NULL DEFAULT 0,
        \`deductions\` DECIMAL(12,2) NOT NULL DEFAULT 0,
        \`net_salary\` DECIMAL(12,2) NOT NULL,
        \`paid_on\` DATE NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_payroll_user_period\` (\`user_id\`, \`period_start\`, \`period_end\`),
        CONSTRAINT \`FK_payroll_user_id\` FOREIGN KEY (\`user_id\`)
          REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Children first.
    for (const name of [
      'payroll_records',
      'training_enrollments',
      'trainings',
      'performance_reviews',
      'goals',
      'leave_requests',
      'overtime_records',
      'attendance_records',
    ]) {
      await queryRunner.query(`DROP TABLE \`${name}\``);
    }
    await queryRunner.query(`
      ALTER TABLE \`user_profiles\`
        DROP FOREIGN KEY \`FK_user_profiles_reporting_manager_id\`,
        DROP FOREIGN KEY \`FK_user_profiles_shift_id\`,
        DROP INDEX \`IDX_user_profiles_reporting_manager_id\`,
        DROP INDEX \`IDX_user_profiles_shift_id\`,
        DROP COLUMN \`reporting_manager_id\`,
        DROP COLUMN \`shift_id\`
    `);
    await queryRunner.query('DROP TABLE `work_shifts`');
  }
}
