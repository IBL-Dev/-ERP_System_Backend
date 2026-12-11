import { registerAs } from '@nestjs/config';

/**
 * General application settings.
 * Access with: configService.get('app.port')
 */
export default registerAs('app', () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  // id of the existing "Administration" department; every new admin account
  // is placed in it. Change it here (env), not in the code.
  adminDepartmentId: Number(process.env.ADMIN_DEPARTMENT_ID ?? 1),
}));
