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

  it('rejects wildcard CORS in production but allows it in development', () => {
    expect(() =>
      validateEnv({ ...validEnv, NODE_ENV: 'production', CORS_ORIGINS: '*' }),
    ).toThrow('must not contain "*" in production');
    expect(() => validateEnv({ ...validEnv, CORS_ORIGINS: '*' })).not.toThrow();
  });
});
