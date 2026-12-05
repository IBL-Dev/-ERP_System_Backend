import { registerAs } from '@nestjs/config';

/**
 * General application settings.
 * Access with: configService.get('app.port')
 */
export default registerAs('app', () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
}));
