export {
  ALL_PERMISSIONS,
  STAFF_ROLE_SLUGS,
  SYSTEM_ROLE,
  SYSTEM_ROLE_DEFAULT_PERMISSIONS,
  getEffectivePermissions,
  hasAllPermissions,
} from './role-permissions';
export type { SystemRoleSlug } from './role-permissions';
export { PermissionsService } from './permissions.service';
export type { RbacPermissionSource } from './permissions.service';
