import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import { PerformanceReview } from './performance-review.entity.js';

/** One comment in a review's discussion thread. */
@Entity({ name: 'review_comments' })
@Index('IDX_review_comments_review_id', ['reviewId'])
export class ReviewComment {
  @PrimaryGeneratedColumn({ name: 'id' })
  id: number;

  @Column({ name: 'review_id', type: 'int' })
  reviewId: number;

  @Column({ name: 'author_id', type: 'int', nullable: true })
  authorId: number | null;

  @Column({ name: 'text', type: 'varchar', length: 1000 })
  text: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp',
    precision: 0,
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt: Date;

  @ManyToOne(() => PerformanceReview, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'review_id',
    foreignKeyConstraintName: 'FK_review_comments_review_id',
  })
  review: Relation<PerformanceReview>;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'author_id',
    foreignKeyConstraintName: 'FK_review_comments_author_id',
  })
  author: Relation<User> | null;
}
