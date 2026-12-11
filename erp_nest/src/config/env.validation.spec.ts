import { validateEnv } from './env.validation.js';

const validEnv = {
  NODE_ENV: 'development',
  PORT: '4000',
  DB_HOST: 'localhost',
  DB_PORT: '3306',
  DB_USERNAME: 'root',
  DB_PASSWORD: 'secret',
  DB_NAME: 'ibl_erp',
  CORS_ORIGINS: 'http://localhost:3000,http://localhost:5173',
  SESSION_SECRET: 'a-test-secret-that-is-at-least-32-characters-long',
};

describe('validateEnv', () => {
  it('accepts a valid configuration', () => {
    expect(validateEnv(validEnv)).toEqual(validEnv);
  });

  it('rejects missing database settings', () => {
    expect(() => validateEnv({ ...validEnv, DB_NAME: '' })).toThrow(
      'DB_NAME is required',
    );
  });

  it('validates the optional ADMIN_DEPARTMENT_ID', () => {
    expect(() =>
      validateEnv({ ...validEnv, ADMIN_DEPARTMENT_ID: '1' }),
    ).not.toThrow();
    for (const bad of ['0', '-2', 'abc', '1.5']) {
      expect(() =>
        validateEnv({ ...validEnv, ADMIN_DEPARTMENT_ID: bad }),
      ).toThrow('ADMIN_DEPARTMENT_ID must be a positive whole number');
    }
  });

  it('rejects an invalid port', () => {
    expect(() => validateEnv({ ...validEnv, DB_PORT: 'abc' })).toThrow(
      'DB_PORT must be a number',
    );
  });

  it('rejects a malformed CORS origin', () => {
    expect(() =>
      validateEnv({ ...validEnv, CORS_ORIGINS: 'http://localhost:3000/' }),
    ).toThrow('invalid origin');
  });

  it('requires CORS_ORIGINS in production', () => {
    expect(() =>
      validateEnv({ ...validEnv, NODE_ENV: 'production', CORS_ORIGINS: '' }),
    ).toThrow('CORS_ORIGINS is required in production');
  });

  it('rejects wildcard CORS in production', () => {
    expect(() =>
      validateEnv({ ...validEnv, NODE_ENV: 'production', CORS_ORIGINS: '*' }),
    ).toThrow('must not contain "*" in production');
  });

  it('rejects wildcard CORS while credentials are enabled, even in development', () => {
    expect(() => validateEnv({ ...validEnv, CORS_ORIGINS: '*' })).toThrow(
      'must not contain "*" while CORS_CREDENTIALS is enabled',
    );
    // Without credentials a wildcard is harmless in development.
    expect(() =>
      validateEnv({
        ...validEnv,
        CORS_ORIGINS: '*',
        CORS_CREDENTIALS: 'false',
      }),
    ).not.toThrow();
  });

  it('requires a session secret of at least 32 characters', () => {
    expect(() =>
      validateEnv({ ...validEnv, SESSION_SECRET: undefined }),
    ).toThrow('SESSION_SECRET is required');
    expect(() =>
      validateEnv({ ...validEnv, SESSION_SECRET: 'too-short' }),
    ).toThrow('at least 32 characters');
  });

  it('validates the optional session settings', () => {
    expect(() =>
      validateEnv({ ...validEnv, SESSION_MAX_AGE_HOURS: '0' }),
    ).toThrow('SESSION_MAX_AGE_HOURS');
    expect(() =>
      validateEnv({ ...validEnv, SESSION_MAX_AGE_HOURS: 'abc' }),
    ).toThrow('SESSION_MAX_AGE_HOURS');
    expect(() =>
      validateEnv({ ...validEnv, SESSION_COOKIE_SECURE: 'yes' }),
    ).toThrow('SESSION_COOKIE_SECURE must be "true" or "false"');
    expect(() => validateEnv({ ...validEnv, TRUST_PROXY: 'maybe' })).toThrow(
      'TRUST_PROXY must be "true" or "false"',
    );
    expect(() =>
      validateEnv({
        ...validEnv,
        SESSION_MAX_AGE_HOURS: '12',
        SESSION_COOKIE_SECURE: 'false',
        TRUST_PROXY: 'true',
      }),
    ).not.toThrow();
  });
});
