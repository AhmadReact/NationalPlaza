import { SetMetadata } from '@nestjs/common';
import { Permission } from '../../../generated/prisma/client';

export const PERMISSIONS_KEY = 'permissions';

/**
 * Require the authenticated user to have all listed permissions
 * (resolved from their role via the RBAC matrix).
 */
export const Permissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
