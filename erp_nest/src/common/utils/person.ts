import { BadRequestException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import { User } from '../../modules/users/entities/user.entity.js';

export interface PersonRef {
  id: number;
  email: string;
  firstName: string | null;
  lastName: string | null;
}

/** Short reference to a user. The user must be loaded with its profile. */
export function personRef(user: User | null | undefined): PersonRef | null {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    firstName: user.profile?.firstName ?? null,
    lastName: user.profile?.lastName ?? null,
  };
}

/** Relations to load so personRef() has the name. */
export const WITH_PROFILE = { profile: true } as const;

/** 400 unless the id belongs to a user that has a profile (an employee). */
export async function assertEmployeeExists(
  users: Repository<User>,
  id: number,
  field = 'employeeId',
): Promise<void> {
  const found = await users.exists({ where: { id, profile: { userId: id } } });
  if (!found) {
    throw new BadRequestException(`${field} does not exist`);
  }
}

/** 400 when from is after to. */
export function assertDateOrder(from: string, to: string, label: string) {
  if (from > to) {
    throw new BadRequestException(`${label}: the start must not be after the end`);
  }
}

/** MySQL error code for a duplicate unique key. */
export const isDuplicateEntry = (error: unknown): boolean =>
  (error as { code?: string }).code === 'ER_DUP_ENTRY';
