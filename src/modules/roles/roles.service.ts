import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Permission } from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import {
  ALL_PERMISSIONS,
  SYSTEM_ROLE,
  hasAllPermissions,
} from '../auth/rbac/role-permissions';
import {
  CreateRoleDto,
  RoleResponseDto,
  UpdateRoleDto,
} from './dto/role.dto';
import {
  RoleRepository,
  RoleWithPermissions,
} from './repositories/role.repository';

@Injectable()
export class RolesService {
  constructor(private readonly roleRepository: RoleRepository) {}

  listPermissions() {
    return ApiResponse.success(
      [...ALL_PERMISSIONS],
      'Permissions fetched successfully',
    );
  }

  async findAll() {
    const roles = await this.roleRepository.findAll();
    return ApiResponse.success(
      roles.map((role) => this.toRoleResponse(role)),
      'Roles fetched successfully',
    );
  }

  async findOne(id: string) {
    const role = await this.requireRole(id);
    return ApiResponse.success(
      this.toRoleResponse(role),
      'Role fetched successfully',
    );
  }

  async create(dto: CreateRoleDto) {
    const slug = dto.slug?.trim()
      ? await this.requireAvailableSlug(this.slugify(dto.slug), undefined)
      : await this.ensureUniqueSlug(this.slugify(dto.name));
    this.assertAdminPermissions(slug, dto.permissions);

    const role = await this.roleRepository.createWithPermissions({
      slug,
      name: dto.name.trim(),
      description: dto.description?.trim() || null,
      permissions: dto.permissions,
    });

    return ApiResponse.created(
      this.toRoleResponse(role),
      'Role created successfully',
    );
  }

  async update(id: string, dto: UpdateRoleDto) {
    const existing = await this.requireRole(id);

    if (dto.slug !== undefined && existing.isSystem) {
      throw new BadRequestException('System role slugs cannot be changed');
    }

    const nextSlug =
      dto.slug !== undefined
        ? await this.requireAvailableSlug(this.slugify(dto.slug), existing.id)
        : existing.slug;

    if (dto.permissions !== undefined) {
      this.assertAdminPermissions(nextSlug, dto.permissions);
    }

    const data: Parameters<RoleRepository['update']>[1] = {};
    if (dto.name !== undefined) {
      data.name = dto.name.trim();
    }
    if (dto.slug !== undefined) {
      data.slug = nextSlug;
    }
    if (dto.description !== undefined) {
      data.description = dto.description?.trim() || null;
    }

    if (Object.keys(data).length > 0) {
      await this.roleRepository.update(id, data);
    }

    const role =
      dto.permissions !== undefined
        ? await this.roleRepository.replacePermissions(id, dto.permissions)
        : await this.requireRole(id);

    return ApiResponse.updated(
      this.toRoleResponse(role),
      'Role updated successfully',
    );
  }

  async remove(id: string) {
    const role = await this.requireRole(id);

    if (role.isSystem) {
      throw new BadRequestException('System roles cannot be deleted');
    }

    if (role._count.users > 0) {
      throw new BadRequestException(
        'Cannot delete a role that still has users assigned',
      );
    }

    await this.roleRepository.delete(id);
    return ApiResponse.deleted('Role deleted successfully');
  }

  toRoleResponse(role: RoleWithPermissions): RoleResponseDto {
    return {
      id: role.id,
      slug: role.slug,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      isDefault: role.isDefault,
      permissions: role.permissions.map((row) => row.permission),
      userCount: role._count.users,
      createdAt: role.createdAt,
      updatedAt: role.updatedAt,
    };
  }

  private async requireRole(id: string): Promise<RoleWithPermissions> {
    const role = await this.roleRepository.findById(id);
    if (!role) {
      throw new NotFoundException('Role not found');
    }
    return role;
  }

  private assertAdminPermissions(
    slug: string,
    permissions: Permission[],
  ): void {
    if (
      slug === SYSTEM_ROLE.ADMIN &&
      !hasAllPermissions(permissions, ALL_PERMISSIONS)
    ) {
      throw new BadRequestException(
        'The Admin role must keep every permission',
      );
    }
  }

  private slugify(name: string): string {
    const slug = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50);

    if (!slug) {
      throw new BadRequestException('Unable to generate a slug from the name');
    }

    return slug;
  }

  private async requireAvailableSlug(
    slug: string,
    excludeId?: string,
  ): Promise<string> {
    const existing = await this.roleRepository.findBySlug(slug);
    if (existing && existing.id !== excludeId) {
      throw new ConflictException('Role slug is already in use');
    }
    return slug;
  }

  private async ensureUniqueSlug(
    slug: string,
    excludeId?: string,
  ): Promise<string> {
    const normalized = this.slugify(slug);
    let candidate = normalized;
    let suffix = 2;

    while (true) {
      const existing = await this.roleRepository.findBySlug(candidate);
      if (!existing || existing.id === excludeId) {
        return candidate;
      }
      const extra = `-${suffix}`;
      const base = normalized.slice(0, Math.max(1, 50 - extra.length));
      candidate = `${base}${extra}`;
      suffix += 1;
    }
  }
}
