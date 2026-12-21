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
import { Training } from './training.entity.js';

export enum EnrollmentStatus {
  ENROLLED = 'ENROLLED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  SCHEDULED = 'SCHEDULED',
  IN_PROGRESS = 'IN_PROGRESS',
}

@Entity({ name: 'training_enrollments' })
@Index('UQ_enrollments_training_user', ['trainingId', 'userId'], {
  unique: true,
})
@Index('IDX_enrollments_user_id', ['userId'])
export class TrainingEnrollment {
  @PrimaryGeneratedColumn({ name: 'id' })
  id: number;

  @Column({ name: 'training_id', type: 'int' })
  trainingId: number;

  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  @Column({
    name: 'status',
    type: 'enum',
    enum: EnrollmentStatus,
    default: EnrollmentStatus.ENROLLED,
  })
  status: EnrollmentStatus;

  @Column({ name: 'completed_on', type: 'date', nullable: true })
  completedOn: string | null;

  @CreatedAtColumn()
  createdAt: Date;

  @UpdatedAtColumn()
  updatedAt: Date;

  @ManyToOne(() => Training, (training) => training.enrollments, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'training_id', foreignKeyConstraintName: 'FK_enrollments_training_id' })
  training: Relation<Training>;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'FK_enrollments_user_id' })
  user: Relation<User>;
}
