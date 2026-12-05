import appConfig from './app.config.js';
import corsConfig from './cors.config.js';
import databaseConfig from './database.config.js';

export { validateEnv } from './env.validation.js';

/** Config namespaces loaded by ConfigModule in AppModule. */
export const configurations = [appConfig, corsConfig, databaseConfig];
