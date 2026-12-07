import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { TypeOrmModuleOptions } from '@nestjs/typeorm';
import type { MysqlDataSourceOptions } from 'typeorm/driver/mysql/MysqlDataSourceOptions.js';

/**
 * Registers the MySQL connection for the whole application.
 * Entities are NOT listed here: each feature module registers its own
 * entities with TypeOrmModule.forFeature([...]) and autoLoadEntities
 * picks them up automatically.
 */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): TypeOrmModuleOptions => {
        const database = config.getOrThrow<MysqlDataSourceOptions>('database');
        return {
          ...database,
          // The running app only needs the migration files when it applies
          // them itself (DB_MIGRATIONS_RUN=true). Otherwise migrations are run
          // with the CLI (npm run migration:run), so they are not loaded here.
          migrations: database.migrationsRun ? database.migrations : [],
          autoLoadEntities: true,
          retryAttempts: 5,
          retryDelay: 3000,
        };
      },
    }),
  ],
})
export class DatabaseModule {}
