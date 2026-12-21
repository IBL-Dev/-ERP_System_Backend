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
import { decimalTransformer } from '../../../common/utils/decimal.transformer.js';
import { User } from '../../users/entities/user.entity.js';

@Entity({ name: 'overtime_records' })
@Index('UQ_overtime_user_date', ['userId', 'workDate'], { unique: true })
@Index('IDX_overtime_work_date', ['workDate'])
export class OvertimeRecord {
  @PrimaryGeneratedColumn({ name: 'id' })
  id: number;

  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  @Column({ name: 'work_date', type: 'date' })
  workDate: string;

  @Column({
    name: 'hours',
    type: 'decimal',
    precision: 4,
    scale: 2,
    transformer: decimalTransformer,
  })
  hours: number;

  @Column({ name: 'reason', type: 'varchar', length: 255, nullable: true })
  reason: string | null;

  @Column({ name: 'recorded_by', type: 'int', nullable: true })
  recordedBy: number | null;

  @CreatedAtColumn()
  createdAt: Date;

  @UpdatedAtColumn()
  updatedAt: Date;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'FK_overtime_user_id' })
  user: Relation<User>;
}
