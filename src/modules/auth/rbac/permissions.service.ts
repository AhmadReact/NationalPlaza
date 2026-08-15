import { Injectable } from '@nestjs/common';
import { Permission } from '../../../generated/prisma/client';
import {
  getEffectivePermissions,
  hasAllPermissions,
} from './role-permissions';

export type RbacPermissionSource = {
  role: { slug: string; permissions: Array<{ permission: Permission }> };
  extraPermissions: Array<{ permission: Permission }>;
};

@Injectable()
export class PermissionsService {
  getEffectivePermissions(user: RbacPermissionSource): Permission[] {
    return getEffectivePermissions({
      roleSlug: user.role.slug,
      rolePermissions: user.role.permissions.map((row) => row.permission),
      extraPermissions: user.extraPermissions.map((row) => row.permission),
    });
  }

  getRolePermissions(user: RbacPermissionSource): Permission[] {
    return user.role.permissions.map((row) => row.permission);
  }

  getExtraPermissions(user: RbacPermissionSource): Permission[] {
    return user.extraPermissions.map((row) => row.permission);
  }

  hasAll(
    granted: readonly Permission[],
    required: readonly Permission[],
  ): boolean {
    return hasAllPermissions(granted, required);
  }
}
