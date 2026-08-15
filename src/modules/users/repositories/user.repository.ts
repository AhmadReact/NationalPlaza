import { Injectable } from '@nestjs/common';
import {
  Permission,
  Prisma,
  User,
  UserStatus,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

const notDeleted: Prisma.UserWhereInput = { deletedAt: null };

export const userRbacInclude = {
  role: {
    include: {
      permissions: true,
    },
  },
  extraPermissions: true,
} satisfies Prisma.UserInclude;

export type UserWithRbac = Prisma.UserGetPayload<{
  include: typeof userRbacInclude;
}>;

@Injectable()
export class UserRepository extends BaseRepository<
  User,
  Prisma.UserCreateInput,
  Prisma.UserUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(UserRepository.name);
  }

  findById(id: string): Promise<UserWithRbac | null> {
    return this.prisma.user.findFirst({
      where: { id, ...notDeleted },
      include: userRbacInclude,
    });
  }

  findByIdIncludingDeleted(id: string): Promise<UserWithRbac | null> {
    return this.prisma.user.findUnique({
      where: { id },
      include: userRbacInclude,
    });
  }

  findMany(params?: Prisma.UserFindManyArgs): Promise<User[]> {
    return this.prisma.user.findMany({
      ...params,
      where: {
        ...notDeleted,
        ...params?.where,
      },
    });
  }

  create(data: Prisma.UserCreateInput): Promise<UserWithRbac> {
    return this.prisma.user.create({ data, include: userRbacInclude });
  }

  update(id: string, data: Prisma.UserUpdateInput): Promise<UserWithRbac> {
    return this.prisma.user.update({
      where: { id },
      data,
      include: userRbacInclude,
    });
  }

  delete(id: string): Promise<User> {
    return this.softDelete(id);
  }

  softDelete(id: string): Promise<UserWithRbac> {
    return this.prisma.user.update({
      where: { id },
      data: { deletedAt: new Date(), status: UserStatus.INACTIVE },
      include: userRbacInclude,
    });
  }

  restore(id: string): Promise<UserWithRbac> {
    return this.prisma.user.update({
      where: { id },
      data: { deletedAt: null, status: UserStatus.ACTIVE },
      include: userRbacInclude,
    });
  }

  count(params?: Prisma.UserCountArgs): Promise<number> {
    return this.prisma.user.count({
      ...params,
      where: {
        ...notDeleted,
        ...params?.where,
      },
    });
  }

  findByEmail(email: string): Promise<UserWithRbac | null> {
    return this.prisma.user.findFirst({
      where: {
        email: email.toLowerCase(),
        ...notDeleted,
      },
      include: userRbacInclude,
    });
  }

  findByEmailVerificationToken(token: string): Promise<UserWithRbac | null> {
    return this.prisma.user.findFirst({
      where: {
        emailVerificationToken: token,
        ...notDeleted,
      },
      include: userRbacInclude,
    });
  }

  findByPasswordResetToken(token: string): Promise<UserWithRbac | null> {
    return this.prisma.user.findFirst({
      where: {
        passwordResetToken: token,
        ...notDeleted,
      },
      include: userRbacInclude,
    });
  }

  async updateRole(id: string, roleId: string): Promise<UserWithRbac> {
    return this.prisma.user.update({
      where: { id },
      data: { role: { connect: { id: roleId } } },
      include: userRbacInclude,
    });
  }

  async updateStatus(id: string, status: UserStatus): Promise<UserWithRbac> {
    return this.prisma.user.update({
      where: { id },
      data: { status },
      include: userRbacInclude,
    });
  }

  async countActiveByRoleSlug(slug: string): Promise<number> {
    return this.prisma.user.count({
      where: {
        ...notDeleted,
        status: UserStatus.ACTIVE,
        role: { slug },
      },
    });
  }

  async replaceExtraPermissions(
    userId: string,
    permissions: Permission[],
    grantedById?: string | null,
  ): Promise<UserWithRbac> {
    await this.prisma.$transaction([
      this.prisma.userExtraPermission.deleteMany({ where: { userId } }),
      ...(permissions.length > 0
        ? [
            this.prisma.userExtraPermission.createMany({
              data: permissions.map((permission) => ({
                userId,
                permission,
                grantedById: grantedById ?? null,
              })),
            }),
          ]
        : []),
    ]);

    const user = await this.findById(userId);
    if (!user) {
      throw new Error(`User ${userId} not found after updating permissions`);
    }
    return user;
  }

  async findPaginated(params: {
    page: number;
    limit: number;
    search?: string;
    roleId?: string;
    roleSlug?: string;
    status?: UserStatus;
  }): Promise<{ items: UserWithRbac[]; total: number }> {
    const { page, limit, search, roleId, roleSlug, status } = params;
    const where: Prisma.UserWhereInput = {
      ...notDeleted,
      ...(roleId ? { roleId } : roleSlug ? { role: { slug: roleSlug } } : {}),
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { email: { contains: search, mode: 'insensitive' } },
              { firstName: { contains: search, mode: 'insensitive' } },
              { lastName: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        include: userRbacInclude,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    return { items, total };
  }
}
