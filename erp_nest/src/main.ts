import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';
import { setupApp } from './app.setup.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });
  const config = app.get(ConfigService);

  // CORS (with credentials), sessions, validation and error format.
  const { store } = setupApp(app);

  // Lets Nest close the database connection cleanly on SIGTERM / SIGINT.
  app.enableShutdownHooks();
  // Close the session store's own MySQL connection on shutdown.
  app.getHttpServer().once('close', () => store.close());

  const port = config.getOrThrow<number>('app.port');
  await app.listen(port);
  Logger.log(
    `ERP backend is running on port ${port} (${config.get('app.nodeEnv')})`,
    'Bootstrap',
  );
}

try {
  await bootstrap();
} catch (error) {
  Logger.error(
    'Failed to start the application',
    (error as Error).stack,
    'Bootstrap',
  );
  process.exit(1);
}
