import { ConflictException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import { ROLES_KEY } from '../../common/decorators/roles.decorator.js';
import { RolesController } from './roles.controller.js';
import { Role } from './entities/role.entity.js';
import { RoleName } from './enums/role-name.enum.js';
import { RolesService } from './roles.service.js';

function createService(duplicate = false) {
  const save = vi.fn((role: Role) => Promise.resolve({ ...role, id: 9 }));
  const repo = {
    createQueryBuilder: () => ({
      where: () => ({ getExists: () => Promise.resolve(duplicate) }),
    }),
    create: (value: Partial<Role>) => value,
    save,
  } as unknown as Repository<Role>;
  return { service: new RolesService(repo), save };
}

describe('RolesService.create', () => {
  it('creates a new role', async () => {
    const { service, save } = createService();
    const role = await service.create({ name: 'Sales_Lead' });
    expect(role).toMatchObject({ id: 9, name: 'Sales_Lead' });
    expect(save).toHaveBeenCalledOnce();
  });

  it('rejects the four system roles in any letter case', async () => {
    const { service, save } = createService();
    for (const name of [...Object.values(RoleName), 'SUPER_ADMIN', 'Admin']) {
      await expect(service.create({ name })).rejects.toBeInstanceOf(
        ConflictException,
      );
    }
    expect(save).not.toHaveBeenCalled();
  });

  it('rejects a duplicate name', async () => {
    const { service, save } = createService(true);
    await expect(service.create({ name: 'Sales_Lead' })).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(save).not.toHaveBeenCalled();
  });
});

describe('RolesController', () => {
  it('is restricted to super_admin', () => {
    expect(Reflect.getMetadata(ROLES_KEY, RolesController)).toEqual([
      RoleName.SUPER_ADMIN,
    ]);
  });
});
