import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { UserProfile } from '../../users/entities/user-profile.entity.js';

@Entity({ name: 'departments' })
@Index('UQ_departments_name', ['name'], { unique: true })
export class Department {
  @PrimaryGeneratedColumn({ name: 'id' })
  id: number;

  @Column({ name: 'name', type: 'varchar', length: 100 })
  name: string;

  @Column({ name: 'description', type: 'varchar', length: 255, nullable: true })
  description: string | null;

  // precision 0 = plain TIMESTAMP (second precision), same as the migration.
  // The defaults are explicit because TypeORM would otherwise assume (6).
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

  /** Department -> UserProfiles (One-to-Many). FK is user_profiles.department_id. */
  @OneToMany(() => UserProfile, (profile) => profile.department)
  userProfiles: Relation<UserProfile[]>;
}
