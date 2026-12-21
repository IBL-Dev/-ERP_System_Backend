import { CreateDateColumn, UpdateDateColumn } from 'typeorm';

// precision 0 = plain TIMESTAMP, the same as the migrations; the defaults are
// explicit because TypeORM would otherwise assume (6).
export const CreatedAtColumn = () =>
  CreateDateColumn({
    name: 'created_at',
    type: 'timestamp',
    precision: 0,
    default: () => 'CURRENT_TIMESTAMP',
  });

export const UpdatedAtColumn = () =>
  UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamp',
    precision: 0,
    default: () => 'CURRENT_TIMESTAMP',
    onUpdate: 'CURRENT_TIMESTAMP',
  });
