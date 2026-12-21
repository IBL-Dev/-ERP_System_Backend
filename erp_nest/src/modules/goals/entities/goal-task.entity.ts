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
import { Goal } from './goal.entity.js';

/** One point on a goal's to-do list. */
@Entity({ name: 'goal_tasks' })
@Index('IDX_goal_tasks_goal_id', ['goalId'])
export class GoalTask {
  @PrimaryGeneratedColumn({ name: 'id' })
  id: number;

  @Column({ name: 'goal_id', type: 'int' })
  goalId: number;

  @Column({ name: 'text', type: 'varchar', length: 255 })
  text: string;

  @Column({ name: 'done', type: 'boolean', default: false })
  done: boolean;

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
    foreignKeyConstraintName: 'FK_goal_tasks_goal_id',
  })
  goal: Relation<Goal>;
}
