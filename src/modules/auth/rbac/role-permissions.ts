import { Permission, Role } from '../../../generated/prisma/client';

/** All resource permissions available in the system. */
export const ALL_PERMISSIONS: readonly Permission[] = [
  Permission.PRODUCTS,
  Permission.ORDERS,
  Permission.USERS,
  Permission.REPORTS,
  Permission.COUPONS,
  Permission.REVIEWS,
] as const;

/**
 * Role → permission matrix.
 *
 * | Permission | Admin | Manager | Sales | Customer |
 * |------------|:-----:|:-------:|:-----:|:--------:|
 * | Products   |  ✓    |    ✓    |   ✓   |    ✓     |
 * | Orders     |  ✓    |    ✓    |   ✓   |    ✓     |
 * | Users      |  ✓    |         |       |          |
 * | Reports    |  ✓    |    ✓    |   ✓   |          |
 * | Coupons    |  ✓    |    ✓    |   ✓   |          |
 * | Reviews    |  ✓    |    ✓    |       |    ✓     |
 */
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  [Role.ADMIN]: ALL_PERMISSIONS,
  [Role.MANAGER]: [
    Permission.PRODUCTS,
    Permission.ORDERS,
    Permission.REPORTS,
    Permission.COUPONS,
    Permission.REVIEWS,
  ],
  [Role.SALES]: [
    Permission.PRODUCTS,
    Permission.ORDERS,
    Permission.REPORTS,
    Permission.COUPONS,
  ],
  [Role.CUSTOMER]: [
    Permission.PRODUCTS,
    Permission.ORDERS,
    Permission.REVIEWS,
  ],
};

export function getPermissionsForRole(role: Role): Permission[] {
  return [...(ROLE_PERMISSIONS[role] ?? [])];
}

export function roleHasPermission(
  role: Role,
  permission: Permission,
): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function roleHasAllPermissions(
  role: Role,
  permissions: Permission[],
): boolean {
  if (permissions.length === 0) {
    return true;
  }
  const granted = ROLE_PERMISSIONS[role] ?? [];
  return permissions.every((permission) => granted.includes(permission));
}

export function roleHasAnyPermission(
  role: Role,
  permissions: Permission[],
): boolean {
  if (permissions.length === 0) {
    return true;
  }
  const granted = ROLE_PERMISSIONS[role] ?? [];
  return permissions.some((permission) => granted.includes(permission));
}
