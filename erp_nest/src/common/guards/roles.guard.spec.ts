import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RoleName } from '../../modules/roles/enums/role-name.enum.js';
import { Roles } from '../decorators/roles.decorator.js';
import { RolesGuard } from './roles.guard.js';

class Controller {
  @Roles(RoleName.ADMIN, RoleName.HR_MANAGER)
  restricted() {}

  @Roles(RoleName.SUPER_ADMIN)
  superAdminOnly() {}

  open() {}
}

/** The route handler as Nest sees it (the decorated prototype method). */
const handlerOf = (name: keyof Controller) =>
  Controller.prototype[name] as () => void;

function contextFor(handler: () => void, role?: RoleName): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => Controller,
    switchToHttp: () => ({
      getRequest: () => ({
        user: role ? { id: 1, email: 'a@b.c', role } : undefined,
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('allows a route without @Roles() for any authenticated user', () => {
    expect(
      guard.canActivate(contextFor(handlerOf('open'), RoleName.HR_EXECUTIVE)),
    ).toBe(true);
  });

  it('allows a listed role', () => {
    expect(
      guard.canActivate(contextFor(handlerOf('restricted'), RoleName.ADMIN)),
    ).toBe(true);
    expect(
      guard.canActivate(
        contextFor(handlerOf('restricted'), RoleName.HR_MANAGER),
      ),
    ).toBe(true);
  });

  it('rejects a role that is not listed', () => {
    expect(() =>
      guard.canActivate(
        contextFor(handlerOf('restricted'), RoleName.HR_EXECUTIVE),
      ),
    ).toThrow(ForbiddenException);
  });

  it('keeps super_admin-only operations away from admin', () => {
    expect(() =>
      guard.canActivate(
        contextFor(handlerOf('superAdminOnly'), RoleName.ADMIN),
      ),
    ).toThrow(ForbiddenException);
  });

  it('always lets super_admin through', () => {
    expect(
      guard.canActivate(
        contextFor(handlerOf('restricted'), RoleName.SUPER_ADMIN),
      ),
    ).toBe(true);
    expect(
      guard.canActivate(
        contextFor(handlerOf('superAdminOnly'), RoleName.SUPER_ADMIN),
      ),
    ).toBe(true);
  });

  it('rejects a request that has no user', () => {
    expect(() =>
      guard.canActivate(contextFor(handlerOf('restricted'))),
    ).toThrow(ForbiddenException);
  });
});
