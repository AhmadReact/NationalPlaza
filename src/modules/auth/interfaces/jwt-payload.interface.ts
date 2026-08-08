import { Permission, Role } from '../../../generated/prisma/client';

export interface JwtPayload {
  sub: string;
  email: string;
  role: Role;
}

/** Runtime user attached to requests by JwtStrategy (class for decorator metadata). */
export class AuthenticatedUser {
  id!: string;
  email!: string;
  role!: Role;
  permissions!: Permission[];
  isEmailVerified!: boolean;
}
