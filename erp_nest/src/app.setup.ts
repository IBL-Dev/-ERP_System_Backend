import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import session from 'express-session';
import MySQLStoreFactory from 'express-mysql-session';
import type { MysqlDataSourceOptions } from 'typeorm/driver/mysql/MysqlDataSourceOptions.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { SESSION_TABLE_NAME } from './config/session.config.js';
import type { SessionSettings } from './config/session.config.js';

const MySQLStore = MySQLStoreFactory(session);

/**
 * Everything the HTTP layer needs besides routes: CORS, sessions,
 * validation and error format. Used by main.ts and by the e2e tests, so the
 * tests run against exactly the same setup as the real server.
 *
 * Returns the session store so the caller can close its database
 * connection on shutdown.
 */
export function setupApp(app: INestApplication): {
  store: { close: () => void };
} {
  const config = app.get(ConfigService);
  const sessionSettings = config.getOrThrow<SessionSettings>('session');
  const database = config.getOrThrow<MysqlDataSourceOptions>('database');

  // Behind a reverse proxy (nginx, load balancer) this makes secure cookies
  // and client IPs (used by rate limiting) work correctly.
  if (sessionSettings.trustProxy) {
    (app as NestExpressApplication).set('trust proxy', 1);
  }

  // Only the origins listed in CORS_ORIGINS may call this API from a browser.
  // Credentials are enabled so the browser sends the session cookie.
  app.enableCors(config.getOrThrow('cors'));

  // Sessions live in MySQL (table `sessions`, created by a migration), so
  // they survive restarts. The store only reads/writes rows; it never
  // creates tables.
  const store = new MySQLStore({
    host: database.host,
    port: database.port,
    user: database.username,
    password: database.password,
    database: database.database,
    createDatabaseTable: false,
    expiration: sessionSettings.maxAgeMs,
    checkExpirationInterval: 15 * 60 * 1000,
    schema: {
      tableName: SESSION_TABLE_NAME,
      columnNames: {
        session_id: 'session_id',
        expires: 'expires',
        data: 'data',
      },
    },
  });

  app.use(
    session({
      name: sessionSettings.name,
      secret: sessionSettings.secret,
      store,
      resave: false,
      // No session (and no cookie) is created until someone logs in.
      saveUninitialized: false,
      // Each request renews the expiry, so maxAge works as an idle timeout.
      rolling: true,
      cookie: {
        httpOnly: true,
        secure: sessionSettings.secureCookie,
        sameSite: 'lax',
        maxAge: sessionSettings.maxAgeMs,
      },
    }),
  );

  // Rejects unknown fields and wrong types before they reach the services.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  return { store };
}
