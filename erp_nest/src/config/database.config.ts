import { join } from 'node:path';
import { registerAs } from '@nestjs/config';
import type { MysqlDataSourceOptions } from 'typeorm/driver/mysql/MysqlDataSourceOptions.js';

// When running from source (tsx / vitest) migration files are .ts,
// when running the compiled app (dist/) they are .js.
const fileExtension = import.meta.filename.endsWith('.ts') ? 'ts' : 'js';

/**
 * Single source of truth for the MySQL connection.
 * It is used by the Nest application (DatabaseModule) and by the
 * TypeORM CLI (src/database/data-source.ts), so both always agree.
 */
export function buildDatabaseOptions(
  env: NodeJS.ProcessEnv,
): MysqlDataSourceOptions {
  return {
    type: 'mysql',
    host: env.DB_HOST ?? 'localhost',
    port: Number(env.DB_PORT ?? 3306),
    username: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_NAME ?? 'ibl_erp',
    charset: 'utf8mb4',
    timezone: 'Z',
    // Never let TypeORM alter the schema automatically. Use migrations.
    synchronize: false,
    logging: env.DB_LOGGING === 'true' ? true : ['error', 'warn', 'migration'],
    migrationsRun: env.DB_MIGRATIONS_RUN === 'true',
    migrations: [
      join(
        import.meta.dirname,
        '..',
        'database',
        'migrations',
        `*.${fileExtension}`,
      ),
    ],
  };
}

/**
 * Access with: configService.get('database')
 */
export default registerAs('database', () => buildDatabaseOptions(process.env));
