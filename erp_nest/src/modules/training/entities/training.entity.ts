import {
  Column,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import {
  CreatedAtColumn,
  UpdatedAtColumn,
} from '../../../common/utils/columns.js';
import { TrainingEnrollment } from './training-enrollment.entity.js';

@Entity({ name: 'trainings' })
@Index('UQ_trainings_title_start', ['title', 'startDate'], { unique: true })
export class Training {
  @PrimaryGeneratedColumn({ name: 'id' })
  id: number;

  @Column({ name: 'title', type: 'varchar', length: 150 })
  title: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'provider', type: 'varchar', length: 150, nullable: true })
  provider: string | null;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date' })
  endDate: string;

  @Column({ name: 'created_by', type: 'int', nullable: true })
  createdBy: number | null;

  @CreatedAtColumn()
  createdAt: Date;

  @UpdatedAtColumn()
  updatedAt: Date;

  @OneToMany(() => TrainingEnrollment, (enrollment) => enrollment.training)
  enrollments: Relation<TrainingEnrollment[]>;
}
