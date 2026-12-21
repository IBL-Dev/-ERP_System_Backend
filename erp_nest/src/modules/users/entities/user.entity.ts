import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Role } from '../../roles/entities/role.entity.js';
import { UserProfile } from './user-profile.entity.js';

@Entity({ name: 'users' })
@Index('UQ_users_email', ['email'], { unique: true })
@Index('IDX_users_role_id', ['roleId'])
@Index('IDX_users_created_by', ['createdBy'])
export class User {
  @PrimaryGeneratedColumn({ name: 'id' })
  id: number;

  @Column({ name: 'email', type: 'varchar', length: 100 })
  email: string;

  /**
   * Hidden from normal queries (select: false) so it is never returned by
   * accident. The future auth module must request it explicitly.
   */
  @Column({
    name: 'password_hash',
    type: 'varchar',
    length: 255,
    select: false,
  })
  passwordHash: string;

  @Column({ name: 'role_id', type: 'int' })
  roleId: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({
    name: 'last_login_at',
    type: 'timestamp',
    precision: 0,
    nullable: true,
  })
  lastLoginAt: Date | null;

  @Column({ name: 'created_by', type: 'int', nullable: true })
  createdBy: number | null;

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

  /** User -> Role (Many-to-One). Deleting a role that is in use is blocked. */
  @ManyToOne(() => Role, (role) => role.users, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'role_id', foreignKeyConstraintName: 'FK_users_role_id' })
  role: Relation<Role>;

  /** The existing user who created this account (self-reference). */
  @ManyToOne(() => User, (user) => user.createdUsers, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'created_by',
    foreignKeyConstraintName: 'FK_users_created_by',
  })
  creator: Relation<User> | null;

  /** Accounts created by this user (self-referencing One-to-Many). */
  @OneToMany(() => User, (user) => user.creator)
  createdUsers: Relation<User[]>;

  /** User -> UserProfile (One-to-One). The FK is on user_profiles.user_id. */
  @OneToOne(() => UserProfile, (profile) => profile.user)
  profile: Relation<UserProfile>;
}
