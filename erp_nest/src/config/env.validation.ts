const NODE_ENVS = ['development', 'production', 'test'];

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function isValidPort(value: unknown): boolean {
  const port = Number(value);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

function isValidOrigin(value: string): boolean {
  try {
    return new URL(value).origin === value;
  } catch {
    return false;
  }
}

/**
 * Validates environment variables once, at application start-up.
 * If anything is missing or invalid the app refuses to start with a clear
 * message, instead of failing later with a confusing database error.
 */
export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const errors: string[] = [];
  const nodeEnv = asString(config.NODE_ENV) || 'development';

  if (!NODE_ENVS.includes(nodeEnv)) {
    errors.push(`NODE_ENV must be one of: ${NODE_ENVS.join(', ')}`);
  }

  if (config.PORT !== undefined && !isValidPort(config.PORT)) {
    errors.push('PORT must be a number between 1 and 65535');
  }

  if (config.ADMIN_DEPARTMENT_ID !== undefined) {
    const id = Number(config.ADMIN_DEPARTMENT_ID);
    if (!Number.isInteger(id) || id < 1) {
      errors.push('ADMIN_DEPARTMENT_ID must be a positive whole number');
    }
  }

  for (const key of ['DB_HOST', 'DB_USERNAME', 'DB_NAME']) {
    if (!config[key]) {
      errors.push(`${key} is required`);
    }
  }

  if (config.DB_PORT !== undefined && !isValidPort(config.DB_PORT)) {
    errors.push('DB_PORT must be a number between 1 and 65535');
  }

  const origins = asString(config.CORS_ORIGINS)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  for (const origin of origins) {
    if (origin === '*') {
      if (nodeEnv === 'production') {
        errors.push('CORS_ORIGINS must not contain "*" in production');
      }
    } else if (!isValidOrigin(origin)) {
      errors.push(
        `CORS_ORIGINS contains an invalid origin: "${origin}" (expected e.g. https://erp.example.com, without a trailing slash)`,
      );
    }
  }

  // Session cookies are sent with credentials, and browsers refuse a wildcard
  // origin together with credentials, so never allow that combination.
  if (origins.includes('*') && config.CORS_CREDENTIALS !== 'false') {
    errors.push(
      'CORS_ORIGINS must not contain "*" while CORS_CREDENTIALS is enabled (list the exact frontend origins instead)',
    );
  }

  if (nodeEnv === 'production' && origins.length === 0) {
    errors.push('CORS_ORIGINS is required in production');
  }

  // ---------- Session ----------
  if (asString(config.SESSION_SECRET).length < 32) {
    errors.push(
      'SESSION_SECRET is required and must be at least 32 characters long',
    );
  }

  if (config.SESSION_MAX_AGE_HOURS !== undefined) {
    const hours = Number(config.SESSION_MAX_AGE_HOURS);
    if (!Number.isFinite(hours) || hours <= 0) {
      errors.push('SESSION_MAX_AGE_HOURS must be a number greater than 0');
    }
  }

  for (const key of ['SESSION_COOKIE_SECURE', 'TRUST_PROXY']) {
    if (
      config[key] !== undefined &&
      !['true', 'false'].includes(asString(config[key]))
    ) {
      errors.push(`${key} must be "true" or "false"`);
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `Invalid environment configuration:\n - ${errors.join('\n - ')}`,
    );
  }

  return config;
}
