import bcrypt from 'bcrypt';
import type { EntityManager } from 'typeorm';
import { BCRYPT_SALT_ROUNDS } from '../modules/auth/auth.service.js';
import { Role } from '../modules/roles/entities/role.entity.js';
import { RoleName } from '../modules/roles/enums/role-name.enum.js';
import { UserProfile } from '../modules/users/entities/user-profile.entity.js';
import { User } from '../modules/users/entities/user.entity.js';
// Same DataSource the TypeORM CLI uses (loads .env, same MySQL connection).
import dataSource from './data-source.js';

/**
 * ONE-TIME bootstrap of the first super_admin account.
 * Run with: npm run seed:super-admin
 *
 * It refuses to run if ANY user already exists, never changes existing
 * rows, and never prints the password.
 */

class BootstrapError extends Error {}

interface BootstrapInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  hireDate: string | null;
}

function readInput(env: NodeJS.ProcessEnv): BootstrapInput {
  const get = (name: string) =>
    (env[`BOOTSTRAP_SUPERADMIN_${name}`] ?? '').trim();
  const problems: string[] = [];

  const email = get('EMAIL').toLowerCase();
  // Do not trim the password: spaces may be intentional.
  const password = env.BOOTSTRAP_SUPERADMIN_PASSWORD ?? '';
  const firstName = get('FIRST_NAME');
  const lastName = get('LAST_NAME');
  const phone = get('PHONE');
  const hireDate = get('HIRE_DATE');

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 100) {
    problems.push(
      'BOOTSTRAP_SUPERADMIN_EMAIL must be a valid email (max 100 characters)',
    );
  }
  // bcrypt only uses the first 72 bytes.
  if (password.length < 12 || Buffer.byteLength(password) > 72) {
    problems.push(
      'BOOTSTRAP_SUPERADMIN_PASSWORD must be 12-72 characters (bytes)',
    );
  }
  if (!firstName || firstName.length > 100) {
    problems.push(
      'BOOTSTRAP_SUPERADMIN_FIRST_NAME is required (max 100 characters)',
    );
  }
  if (!lastName || lastName.length > 100) {
    problems.push(
      'BOOTSTRAP_SUPERADMIN_LAST_NAME is required (max 100 characters)',
    );
  }
  if (phone && !/^[0-9+()\-\s]{7,20}$/.test(phone)) {
    problems.push(
      'BOOTSTRAP_SUPERADMIN_PHONE must contain 7-20 digits, spaces or + - ( )',
    );
  }
  if (
    hireDate &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(hireDate) ||
      Number.isNaN(Date.parse(hireDate)) ||
      new Date(hireDate).toISOString().slice(0, 10) !== hireDate)
  ) {
    problems.push(
      'BOOTSTRAP_SUPERADMIN_HIRE_DATE must be a real date as YYYY-MM-DD',
    );
  }

  if (problems.length > 0) {
    throw new BootstrapError(
      `Invalid bootstrap settings:\n - ${problems.join('\n - ')}`,
    );
  }

  return {
    email,
    password,
    firstName,
    lastName,
    phone: phone || null,
    hireDate: hireDate || null,
  };
}

async function createFirstSuperAdmin(
  manager: EntityManager,
  input: BootstrapInput,
  passwordHash: string,
) {
  // 1. Only for an empty users table.
  const existingUsers = await manager.count(User);
  if (existingUsers > 0) {
    throw new BootstrapError(
      `Aborted: the users table already contains ${existingUsers} user(s). ` +
        'This script only creates the very first account and changes nothing.',
    );
  }

  // 2. Find the role by its exact name (never by a hardcoded id).
  const role = await manager.findOneBy(Role, { name: RoleName.SUPER_ADMIN });
  // MySQL comparison is case-insensitive, so check the exact spelling too.
  if (role?.name !== RoleName.SUPER_ADMIN) {
    throw new BootstrapError(
      `Aborted: role "${RoleName.SUPER_ADMIN}" was not found in the roles table. Run "npm run migration:run" first.`,
    );
  }

  // 3. User + profile together (the surrounding transaction makes it atomic).
  const user = await manager.save(
    manager.create(User, {
      email: input.email,
      passwordHash,
      roleId: role.id,
      isActive: true,
      createdBy: null,
    }),
  );
  await manager.save(
    manager.create(UserProfile, {
      userId: user.id,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      departmentId: null,
      hireDate: input.hireDate,
    }),
  );

  return user.id;
}

async function main(): Promise<void> {
  const input = readInput(process.env);
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);

  // Failed-query logging would print the query parameters (the password
  // hash), so it is switched off for this script.
  dataSource.setOptions({ logging: false });

  try {
    await dataSource.initialize();
  } catch (error) {
    throw new BootstrapError(
      `Could not connect to the database: ${(error as Error).message}`,
    );
  }

  try {
    const userId = await dataSource.transaction((manager) =>
      createFirstSuperAdmin(manager, input, passwordHash),
    );
    console.log(
      `Super admin created: id=${userId}, email=${input.email}, role=${RoleName.SUPER_ADMIN}`,
    );
    console.log(
      'Next: remove the BOOTSTRAP_SUPERADMIN_* values from your .env file.',
    );
  } catch (error) {
    if (error instanceof BootstrapError) throw error;
    const code = (error as { code?: string }).code;
    if (code === 'ER_NO_SUCH_TABLE') {
      throw new BootstrapError(
        'Aborted: tables are missing. Run "npm run migration:run" first.',
      );
    }
    if (code === 'ER_DUP_ENTRY') {
      throw new BootstrapError(
        'Aborted: a user with this email already exists.',
      );
    }
    // Only the message: never the whole error object (it can carry query parameters).
    throw new BootstrapError(
      `Failed, nothing was saved: ${(error as Error).message}`,
    );
  } finally {
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  }
}

try {
  await main();
} catch (error) {
  console.error(
    error instanceof BootstrapError
      ? error.message
      : `Unexpected error: ${(error as Error).message}`,
  );
  process.exitCode = 1;
}
