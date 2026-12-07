import { registerAs } from '@nestjs/config';

export const SESSION_COOKIE_NAME = 'erp.sid';
export const SESSION_TABLE_NAME = 'sessions';

/**
 * Session cookie settings.
 * Access with: configService.get('session')
 *
 * - SESSION_SECRET            required, signs the session cookie
 * - SESSION_MAX_AGE_HOURS     idle timeout, default 8 (renewed on each request)
 * - SESSION_COOKIE_SECURE     "true" | "false"; default: true in production
 * - TRUST_PROXY               "true" when running behind a reverse proxy
 *                             (needed for secure cookies and correct client IPs)
 */
export default registerAs('session', () => {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const maxAgeHours = Number(process.env.SESSION_MAX_AGE_HOURS ?? 8);

  return {
    secret: process.env.SESSION_SECRET ?? '',
    name: SESSION_COOKIE_NAME,
    maxAgeMs: maxAgeHours * 60 * 60 * 1000,
    secureCookie:
      process.env.SESSION_COOKIE_SECURE !== undefined
        ? process.env.SESSION_COOKIE_SECURE === 'true'
        : nodeEnv === 'production',
    trustProxy: process.env.TRUST_PROXY === 'true',
  };
});

export interface SessionSettings {
  secret: string;
  name: string;
  maxAgeMs: number;
  secureCookie: boolean;
  trustProxy: boolean;
}
