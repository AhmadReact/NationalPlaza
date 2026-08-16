import { Injectable } from '@nestjs/common';
import { Permission, Prisma, Role } from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

export const roleListInclude = {
  permissions: true,
  _count: { select: { users: true } },
} satisfies Prisma.RoleInclude;

export type RoleWithPermissions = Prisma.RoleGetPayload<{
  include: typeof roleListInclude;
}>;

@Injectable()
export class RoleRepository extends BaseRepository<
  Role,
  Prisma.RoleCreateInput,
  Prisma.RoleUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(RoleRepository.name);
  }

  findById(id: string): Promise<RoleWithPermissions | null> {
    return this.prisma.role.findUnique({
      where: { id },
      include: roleListInclude,
    });
  }

  findBySlug(slug: string): Promise<RoleWithPermissions | null> {
    return this.prisma.role.findUnique({
      where: { slug },
      include: roleListInclude,
    });
  }

  findDefault(): Promise<RoleWithPermissions | null> {
    return this.prisma.role.findFirst({
      where: { isDefault: true },
      include: roleListInclude,
    });
  }

  findMany(params?: Prisma.RoleFindManyArgs): Promise<Role[]> {
    return this.prisma.role.findMany(params);
  }

  findAll(): Promise<RoleWithPermissions[]> {
    return this.prisma.role.findMany({
      include: roleListInclude,
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
  }

  create(data: Prisma.RoleCreateInput): Promise<RoleWithPermissions> {
    return this.prisma.role.create({
      data,
      include: roleListInclude,
    });
  }

  update(
    id: string,
    data: Prisma.RoleUpdateInput,
  ): Promise<RoleWithPermissions> {
    return this.prisma.role.update({
      where: { id },
      data,
      include: roleListInclude,
    });
  }

  delete(id: string): Promise<Role> {
    return this.prisma.role.delete({ where: { id } });
  }

  count(params?: Prisma.RoleCountArgs): Promise<number> {
    return this.prisma.role.count(params);
  }

  async replacePermissions(
    roleId: string,
    permissions: Permission[],
  ): Promise<RoleWithPermissions> {
    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId } }),
      ...(permissions.length > 0
        ? [
            this.prisma.rolePermission.createMany({
              data: permissions.map((permission) => ({
                roleId,
                permission,
              })),
            }),
          ]
        : []),
    ]);

    const role = await this.findById(roleId);
    if (!role) {
      throw new Error(`Role ${roleId} not found after updating permissions`);
    }
    return role;
  }

  async createWithPermissions(input: {
    slug: string;
    name: string;
    description?: string | null;
    permissions: Permission[];
  }): Promise<RoleWithPermissions> {
    return this.prisma.role.create({
      data: {
        slug: input.slug,
        name: input.name,
        description: input.description ?? null,
        permissions: {
          create: input.permissions.map((permission) => ({ permission })),
        },
      },
      include: roleListInclude,
    });
  }
}
