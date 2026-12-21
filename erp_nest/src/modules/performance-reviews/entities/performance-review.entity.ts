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

export const REVIEW_STAGES = [
  'self-review',
  'manager-review',
  'completed',
] as const;
export type ReviewStage = (typeof REVIEW_STAGES)[number];

@Entity({ name: 'performance_reviews' })
@Index('UQ_reviews_user_period', ['userId', 'periodStart', 'periodEnd'], {
  unique: true,
})
export class PerformanceReview {
  @PrimaryGeneratedColumn({ name: 'id' })
  id: number;

  /** The employee being reviewed. */
  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  /** The person who wrote the review. */
  @Column({ name: 'reviewer_id', type: 'int', nullable: true })
  reviewerId: number | null;

  @Column({ name: 'period_start', type: 'date', nullable: true })
  periodStart: string | null;

  @Column({ name: 'period_end', type: 'date', nullable: true })
  periodEnd: string | null;

  /** Legacy 1-5 rating (Phase 5). The screens use `score`. */
  @Column({ name: 'rating', type: 'tinyint', unsigned: true, nullable: true })
  rating: number | null;

  /** Review period as the screens show it, for example "H2 2026". */
  @Column({ name: 'cycle', type: 'varchar', length: 50, nullable: true })
  cycle: string | null;

  @Column({
    name: 'stage',
    type: 'enum',
    enum: REVIEW_STAGES,
    default: 'completed',
  })
  stage: ReviewStage;

  /** 0-100, set when the review is completed. */
  @Column({ name: 'score', type: 'tinyint', unsigned: true, nullable: true })
  score: number | null;

  @Column({ name: 'review_date', type: 'date', nullable: true })
  reviewDate: string | null;

  /** The HR manager who approved (completed) the review. */
  @Column({ name: 'approved_by', type: 'int', nullable: true })
  approvedBy: number | null;

  @Column({ name: 'comments', type: 'text', nullable: true })
  comments: string | null;

  @CreatedAtColumn()
  createdAt: Date;

  @UpdatedAtColumn()
  updatedAt: Date;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'FK_reviews_user_id' })
  user: Relation<User>;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewer_id', foreignKeyConstraintName: 'FK_reviews_reviewer_id' })
  reviewer: Relation<User> | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'approved_by', foreignKeyConstraintName: 'FK_reviews_approved_by' })
  approver: Relation<User> | null;
}
