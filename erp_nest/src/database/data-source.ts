import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { buildDatabaseOptions } from '../config/database.config.js';

/**
 * DataSource used ONLY by the TypeORM CLI (migration:generate / run / revert).
 * The running application uses DatabaseModule instead.
 * The CLI is not started by Nest, so we load .env ourselves.
 */
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

const fileExtension = import.meta.filename.endsWith('.ts') ? 'ts' : 'js';

export default new DataSource({
  ...buildDatabaseOptions(process.env),
  // The CLI needs to find entities to compare them with the database.
  entities: [
    join(
      import.meta.dirname,
      '..',
      'modules',
      '**',
      `*.entity.${fileExtension}`,
    ),
  ],
});
