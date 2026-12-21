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
import { Goal } from './goal.entity.js';

@Entity({ name: 'goal_comments' })
@Index('IDX_goal_comments_goal_id', ['goalId'])
export class GoalComment {
  @PrimaryGeneratedColumn({ name: 'id' })
  id: number;

  @Column({ name: 'goal_id', type: 'int' })
  goalId: number;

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

  @ManyToOne(() => Goal, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'goal_id',
    foreignKeyConstraintName: 'FK_goal_comments_goal_id',
  })
  goal: Relation<Goal>;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'author_id',
    foreignKeyConstraintName: 'FK_goal_comments_author_id',
  })
  author: Relation<User> | null;
}
