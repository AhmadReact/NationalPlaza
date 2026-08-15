import { Permission } from '../../../generated/prisma/client';

/** All resource permissions available in the system. */
export const ALL_PERMISSIONS: readonly Permission[] = [
  Permission.PRODUCTS,
  Permission.ORDERS,
  Permission.USERS,
  Permission.REPORTS,
  Permission.COUPONS,
  Permission.REVIEWS,
  Permission.INVENTORY,
  Permission.NOTIFICATIONS,
] as const;

export const SYSTEM_ROLE = {
  ADMIN: 'ADMIN',
  MANAGER: 'MANAGER',
  SALES: 'SALES',
  CUSTOMER: 'CUSTOMER',
} as const;

export type SystemRoleSlug = (typeof SYSTEM_ROLE)[keyof typeof SYSTEM_ROLE];

export const STAFF_ROLE_SLUGS: readonly string[] = [
  SYSTEM_ROLE.ADMIN,
  SYSTEM_ROLE.MANAGER,
];

/** Default permission sets for seeded system roles (used by seed only). */
export const SYSTEM_ROLE_DEFAULT_PERMISSIONS: Record<
  SystemRoleSlug,
  readonly Permission[]
> = {
  [SYSTEM_ROLE.ADMIN]: ALL_PERMISSIONS,
  [SYSTEM_ROLE.MANAGER]: [
    Permission.PRODUCTS,
    Permission.ORDERS,
    Permission.REPORTS,
    Permission.COUPONS,
    Permission.REVIEWS,
    Permission.INVENTORY,
    Permission.NOTIFICATIONS,
  ],
  [SYSTEM_ROLE.SALES]: [
    Permission.PRODUCTS,
    Permission.ORDERS,
    Permission.REPORTS,
    Permission.COUPONS,
    Permission.INVENTORY,
  ],
  [SYSTEM_ROLE.CUSTOMER]: [
    Permission.PRODUCTS,
    Permission.ORDERS,
    Permission.REVIEWS,
  ],
};

export function getEffectivePermissions(input: {
  roleSlug: string;
  rolePermissions: readonly Permission[];
  extraPermissions: readonly Permission[];
}): Permission[] {
  if (input.roleSlug === SYSTEM_ROLE.ADMIN) {
    return [...ALL_PERMISSIONS];
  }

  const granted = new Set<Permission>([
    ...input.rolePermissions,
    ...input.extraPermissions,
  ]);
  return [...granted];
}

export function hasAllPermissions(
  granted: readonly Permission[],
  required: readonly Permission[],
): boolean {
  if (required.length === 0) {
    return true;
  }
  return required.every((permission) => granted.includes(permission));
}
