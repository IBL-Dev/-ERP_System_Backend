import { registerAs } from '@nestjs/config';

/**
 * CORS settings. Allowed origins come from the CORS_ORIGINS env variable
 * (comma separated). An empty list means no browser origin is allowed,
 * which is the safe default.
 * Access with: configService.get('cors')
 */
export default registerAs('cors', () => ({
  origin: (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: process.env.CORS_CREDENTIALS !== 'false',
}));
