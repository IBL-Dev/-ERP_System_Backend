import type { Request } from 'express';
import type { RoleName } from '../../modules/roles/enums/role-name.enum.js';

/** What the guards put on the request after a successful session check. */
export interface AuthenticatedUser {
  id: number;
  email: string;
  role: RoleName;
}

export type AuthenticatedRequest = Request & { user: AuthenticatedUser };

// The session stores ONLY the id of the logged-in user.
declare module 'express-session' {
  interface SessionData {
    userId: number;
  }
}
