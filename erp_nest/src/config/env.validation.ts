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

  if (nodeEnv === 'production' && origins.length === 0) {
    errors.push('CORS_ORIGINS is required in production');
  }

  if (errors.length > 0) {
    throw new Error(
      `Invalid environment configuration:\n - ${errors.join('\n - ')}`,
    );
  }

  return config;
}
