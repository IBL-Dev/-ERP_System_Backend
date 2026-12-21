import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Department } from '../../departments/entities/department.entity.js';

export const PAY_GRADES = ['manager', 'executive', 'staff'] as const;
export type PayGrade = (typeof PAY_GRADES)[number];

/** A job position (for example "Stock Controller"). Not a system access role. */
@Entity({ name: 'job_positions' })
@Index('UQ_job_positions_department_name', ['departmentId', 'name'], {
  unique: true,
})
export class JobPosition {
  @PrimaryGeneratedColumn({ name: 'id' })
  id: number;

  @Column({ name: 'name', type: 'varchar', length: 100 })
  name: string;

  @Column({ name: 'department_id', type: 'int' })
  departmentId: number;

  @Column({ name: 'description', type: 'varchar', length: 255, nullable: true })
  description: string | null;

  @Column({
    name: 'pay_grade',
    type: 'enum',
    enum: PAY_GRADES,
    default: 'staff',
  })
  payGrade: PayGrade;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp',
    precision: 0,
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamp',
    precision: 0,
    default: () => 'CURRENT_TIMESTAMP',
    onUpdate: 'CURRENT_TIMESTAMP',
  })
  updatedAt: Date;

  @ManyToOne(() => Department, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'department_id',
    foreignKeyConstraintName: 'FK_job_positions_department_id',
  })
  department: Relation<Department>;
}
