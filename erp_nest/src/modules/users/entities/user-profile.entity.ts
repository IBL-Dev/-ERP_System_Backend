import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Department } from '../../departments/entities/department.entity.js';
import { JobPosition } from '../../job-positions/entities/job-position.entity.js';
import { WorkShift } from '../../work-shifts/entities/work-shift.entity.js';
import { UserProfileStatus } from '../enums/user-profile-status.enum.js';
import { User } from './user.entity.js';

@Entity({ name: 'user_profiles' })
@Index('IDX_user_profiles_department_id', ['departmentId'])
@Index('IDX_user_profiles_reporting_manager_id', ['reportingManagerId'])
@Index('IDX_user_profiles_shift_id', ['shiftId'])
@Index('IDX_user_profiles_position_id', ['positionId'])
export class UserProfile {
  /** Primary key AND foreign key to users.id (One-to-One). */
  @PrimaryColumn({ name: 'user_id', type: 'int' })
  userId: number;

  @Column({ name: 'first_name', type: 'varchar', length: 100 })
  firstName: string;

  @Column({ name: 'last_name', type: 'varchar', length: 100 })
  lastName: string;

  @Column({ name: 'phone', type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  /** NULL until a department is assigned. */
  @Column({ name: 'department_id', type: 'int', nullable: true })
  departmentId: number | null;

  @Column({ name: 'hire_date', type: 'date', nullable: true })
  hireDate: string | null;

  @Column({
    name: 'status',
    type: 'enum',
    enum: UserProfileStatus,
    default: UserProfileStatus.ACTIVE,
  })
  status: UserProfileStatus;

  @Column({
    name: 'emergency_contact',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  emergencyContact: string | null;

  /** Reporting Person: users.id of this employee's manager (self-reference). */
  @Column({ name: 'reporting_manager_id', type: 'int', nullable: true })
  reportingManagerId: number | null;

  @Column({ name: 'shift_id', type: 'int', nullable: true })
  shiftId: number | null;

  @Column({ name: 'position_id', type: 'int', nullable: true })
  positionId: number | null;

  @Column({ name: 'address', type: 'varchar', length: 255, nullable: true })
  address: string | null;

  @Column({ name: 'date_of_birth', type: 'date', nullable: true })
  dateOfBirth: string | null;

  @Column({
    name: 'contract_type',
    type: 'enum',
    enum: ['permanent', 'fixed-term', 'probation'],
    nullable: true,
  })
  contractType: 'permanent' | 'fixed-term' | 'probation' | null;

  @Column({ name: 'contract_start', type: 'date', nullable: true })
  contractStart: string | null;

  @Column({ name: 'contract_end', type: 'date', nullable: true })
  contractEnd: string | null;

  /** Deleting the user deletes the profile (ON DELETE CASCADE). */
  @OneToOne(() => User, (user) => user.profile, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'FK_user_profiles_user_id',
  })
  user: Relation<User>;

  /** UserProfile -> Department (Many-to-One), optional. */
  @ManyToOne(() => Department, (department) => department.userProfiles, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'department_id',
    foreignKeyConstraintName: 'FK_user_profiles_department_id',
  })
  department: Relation<Department> | null;

  /** The reporting person (manager). Cleared if that user is removed. */
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'reporting_manager_id',
    foreignKeyConstraintName: 'FK_user_profiles_reporting_manager_id',
  })
  reportingManager: Relation<User> | null;

  /** The assigned work shift, optional. */
  @ManyToOne(() => WorkShift, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'shift_id',
    foreignKeyConstraintName: 'FK_user_profiles_shift_id',
  })
  shift: Relation<WorkShift> | null;

  /** The job position, optional. Cleared if the position is removed. */
  @ManyToOne(() => JobPosition, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'position_id',
    foreignKeyConstraintName: 'FK_user_profiles_position_id',
  })
  position: Relation<JobPosition> | null;
}
