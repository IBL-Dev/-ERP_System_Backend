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
import { decimalTransformer } from '../../../common/utils/decimal.transformer.js';
import { User } from '../../users/entities/user.entity.js';

const money = (name: string) => ({
  name,
  type: 'decimal' as const,
  precision: 12,
  scale: 2,
  transformer: decimalTransformer,
});

/** Read-only in Phase 5: the API only reads this table. */
@Entity({ name: 'payroll_records' })
@Index('UQ_payroll_user_period', ['userId', 'periodStart', 'periodEnd'], {
  unique: true,
})
export class PayrollRecord {
  @PrimaryGeneratedColumn({ name: 'id' })
  id: number;

  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  @Column({ name: 'period_start', type: 'date' })
  periodStart: string;

  @Column({ name: 'period_end', type: 'date' })
  periodEnd: string;

  @Column(money('basic_salary'))
  basicSalary: number;

  @Column({ ...money('allowances'), default: 0 })
  allowances: number;

  @Column({ ...money('deductions'), default: 0 })
  deductions: number;

  @Column(money('net_salary'))
  netSalary: number;

  @Column({ name: 'paid_on', type: 'date', nullable: true })
  paidOn: string | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp',
    precision: 0,
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt: Date;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'FK_payroll_user_id' })
  user: Relation<User>;
}
