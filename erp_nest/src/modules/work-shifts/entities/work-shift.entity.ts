import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import {
  CreatedAtColumn,
  UpdatedAtColumn,
} from '../../../common/utils/columns.js';

@Entity({ name: 'work_shifts' })
@Index('UQ_work_shifts_name', ['name'], { unique: true })
export class WorkShift {
  @PrimaryGeneratedColumn({ name: 'id' })
  id: number;

  @Column({ name: 'name', type: 'varchar', length: 100 })
  name: string;

  /** 'HH:MM:SS' */
  @Column({ name: 'start_time', type: 'time' })
  startTime: string;

  /** 'HH:MM:SS'. Earlier than start_time means the shift ends the next day. */
  @Column({ name: 'end_time', type: 'time' })
  endTime: string;

  @Column({ name: 'description', type: 'varchar', length: 255, nullable: true })
  description: string | null;

  /** Arriving more than this many minutes after the start counts as late. */
  @Column({ name: 'grace_minutes', type: 'smallint', unsigned: true, default: 0 })
  graceMinutes: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreatedAtColumn()
  createdAt: Date;

  @UpdatedAtColumn()
  updatedAt: Date;
}
