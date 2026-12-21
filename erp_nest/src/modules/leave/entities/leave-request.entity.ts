import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import {
  CreatedAtColumn,
  UpdatedAtColumn,
} from '../../../common/utils/columns.js';
import { User } from '../../users/entities/user.entity.js';

export enum LeaveType {
  ANNUAL = 'ANNUAL',
  SICK = 'SICK',
  CASUAL = 'CASUAL',
  UNPAID = 'UNPAID',
  OTHER = 'OTHER',
}

export enum LeaveStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
}

@Entity({ name: 'leave_requests' })
@Index('IDX_leave_user_id', ['userId'])
@Index('IDX_leave_status', ['status'])
export class LeaveRequest {
  @PrimaryGeneratedColumn({ name: 'id' })
  id: number;

  /** The employee the leave is for. */
  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  @Column({ name: 'leave_type', type: 'enum', enum: LeaveType })
  leaveType: LeaveType;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date' })
  endDate: string;

  @Column({ name: 'reason', type: 'varchar', length: 255, nullable: true })
  reason: string | null;

  @Column({
    name: 'status',
    type: 'enum',
    enum: LeaveStatus,
    default: LeaveStatus.PENDING,
  })
  status: LeaveStatus;

  /** Who submitted the request. */
  @Column({ name: 'requested_by', type: 'int', nullable: true })
  requestedBy: number | null;

  /** Who approved or rejected it, and when. */
  @Column({ name: 'decided_by', type: 'int', nullable: true })
  decidedBy: number | null;

  @Column({
    name: 'decided_at',
    type: 'timestamp',
    precision: 0,
    nullable: true,
  })
  decidedAt: Date | null;

  @Column({ name: 'decision_note', type: 'varchar', length: 255, nullable: true })
  decisionNote: string | null;

  @CreatedAtColumn()
  createdAt: Date;

  @UpdatedAtColumn()
  updatedAt: Date;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'FK_leave_user_id' })
  user: Relation<User>;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'decided_by', foreignKeyConstraintName: 'FK_leave_decided_by' })
  decider: Relation<User> | null;
}
