import {
  BadRequestException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { DataSource, Repository } from 'typeorm';
import { ROLES_KEY } from '../../common/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import type { AuthService } from '../auth/auth.service.js';
import type { Department } from '../departments/entities/department.entity.js';
import type { Role } from '../roles/entities/role.entity.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import type { User } from '../users/entities/user.entity.js';
import { AdminsController } from './admins.controller.js';
import { AdminsService } from './admins.service.js';

const actor: AuthenticatedUser = {
  id: 1,
  email: 'super@example.com',
  role: RoleName.SUPER_ADMIN,
};

function createService(options: {
  targetRole?: string | null; // null = user does not exist
  adminRole?: { id: number; name: string } | null;
  departmentExists?: boolean;
}) {
  const { targetRole = RoleName.ADMIN, departmentExists = true } = options;
  const adminRole =
    options.adminRole === undefined
      ? { id: 2, name: RoleName.ADMIN }
      : options.adminRole;

  const update = vi.fn(() => Promise.resolve({ affected: 1 }));
  const find = vi.fn(() =>
    Promise.resolve([
      {
        id: 10,
        email: 'a@example.com',
        isActive: true,
        role: { id: 2, name: RoleName.ADMIN },
        profile: {
          firstName: 'Ann',
          lastName: 'Admin',
          phone: null,
          hireDate: '2025-01-15',
          department: { id: 1, name: 'Administration' },
        },
      },
    ]),
  );
  const register = vi.fn(() => Promise.resolve({ id: 10 }));
  const getUserResponse = vi.fn(() => Promise.resolve({ id: 10 }));

  const service = new AdminsService(
    { getOrThrow: () => 1 } as unknown as ConfigService,
    {
      transaction: (work: (manager: unknown) => Promise<void>) =>
        work({ update }),
    } as unknown as DataSource,
    { register, getUserResponse } as unknown as AuthService,
    {
      find,
      findOne: () =>
        Promise.resolve(
          targetRole === null ? null : { id: 10, role: { name: targetRole } },
        ),
    } as unknown as Repository<User>,
    { findOneBy: () => Promise.resolve(adminRole) } as unknown as Repository<Role>,
    {
      existsBy: () => Promise.resolve(departmentExists),
    } as unknown as Repository<Department>,
  );
  return { service, update, register, find };
}

const newAdmin = {
  email: 'new@example.com',
  password: 'Passw0rd!test',
  firstName: 'New',
  lastName: 'Admin',
};

describe('AdminsService.findAll', () => {
  it('lists only admin-role accounts, mapped without secrets', async () => {
    const { service, find } = createService({});
    const admins = await service.findAll();
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { role: { name: RoleName.ADMIN } } }),
    );
    expect(admins).toEqual([
      {
        id: 10,
        email: 'a@example.com',
        isActive: true,
        role: { id: 2, name: RoleName.ADMIN },
        firstName: 'Ann',
        lastName: 'Admin',
        phone: null,
        department: { id: 1, name: 'Administration' },
        hireDate: '2025-01-15',
      },
    ]);
    expect(JSON.stringify(admins)).not.toContain('password');
  });
});

describe('AdminsService.create', () => {
  it('always uses the admin role, the configured department and the actor', async () => {
    const { service, register } = createService({});
    await service.create(newAdmin, actor);
    expect(register).toHaveBeenCalledWith(
      { ...newAdmin, roleId: 2, departmentId: 1 },
      actor,
    );
  });

  it('fails clearly when the admin role is missing', async () => {
    const { service, register } = createService({ adminRole: null });
    await expect(service.create(newAdmin, actor)).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
    expect(register).not.toHaveBeenCalled();
  });
});

describe('AdminsService.update', () => {
  it('updates user and profile fields', async () => {
    const { service, update } = createService({});
    await service.update(10, { firstName: 'Jane', isActive: false });
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('rejects an empty update', async () => {
    const { service } = createService({});
    await expect(service.update(10, {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('refuses to change a super_admin', async () => {
    const { service, update } = createService({
      targetRole: RoleName.SUPER_ADMIN,
    });
    await expect(
      service.update(10, { firstName: 'X' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(update).not.toHaveBeenCalled();
  });

  it('only finds admins (other roles and missing users are 404)', async () => {
    for (const targetRole of [RoleName.HR_MANAGER, null]) {
      const { service } = createService({ targetRole });
      await expect(
        service.update(10, { firstName: 'X' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    }
  });

  it('rejects an unknown department', async () => {
    const { service, update } = createService({ departmentExists: false });
    await expect(
      service.update(10, { departmentId: 999 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(update).not.toHaveBeenCalled();
  });
});

describe('AdminsController', () => {
  it('is restricted to super_admin', () => {
    expect(Reflect.getMetadata(ROLES_KEY, AdminsController)).toEqual([
      RoleName.SUPER_ADMIN,
    ]);
  });
});
