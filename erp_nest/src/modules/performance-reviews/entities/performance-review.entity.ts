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

  @Column({ name: 'period_start', type: 'date' })
  periodStart: string;

  @Column({ name: 'period_end', type: 'date' })
  periodEnd: string;

  /** 1 (lowest) to 5 (highest). */
  @Column({ name: 'rating', type: 'tinyint', unsigned: true })
  rating: number;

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
}
