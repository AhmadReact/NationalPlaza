import { Permission } from '../../../generated/prisma/client';

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

/** Runtime user attached to requests by JwtStrategy (class for decorator metadata). */
export class AuthenticatedUser {
  id!: string;
  email!: string;
  roleId!: string;
  roleSlug!: string;
  permissions!: Permission[];
  isEmailVerified!: boolean;
}
