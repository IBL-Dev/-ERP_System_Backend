import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });
  const config = app.get(ConfigService);

  // Only the origins listed in CORS_ORIGINS may call this API from a browser.
  app.enableCors(config.getOrThrow('cors'));

  // Lets Nest close the database connection cleanly on SIGTERM / SIGINT.
  app.enableShutdownHooks();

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
