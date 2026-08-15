import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

/** Require the authenticated user to have one of the listed role slugs. */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
