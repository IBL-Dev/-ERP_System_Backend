import {
  Column,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { User } from '../../users/entities/user.entity.js';

@Entity({ name: 'roles' })
@Index('UQ_roles_name', ['name'], { unique: true })
export class Role {
  @PrimaryGeneratedColumn({ name: 'id' })
  id: number;

  @Column({ name: 'name', type: 'varchar', length: 50 })
  name: string;

  /** Role -> Users (One-to-Many). The foreign key lives on users.role_id. */
  @OneToMany(() => User, (user) => user.role)
  users: Relation<User[]>;
}
